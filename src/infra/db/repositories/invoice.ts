import {
	and,
	asc,
	between,
	eq,
	gt,
	isNotNull,
	isNull,
	lte,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import type {
	InvoiceListItem,
	InvoiceRepository,
	InvoiceSource,
	NewInvoice,
	PendingInvoice,
} from "../../../core/ports/invoice.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import {
	entries,
	invoices,
	patients,
	payers,
	procedures,
	receipts,
} from "../schema.ts";
import { entryJoins, entryNameColumns } from "./revenue-sql.ts";

const columns = {
	id: invoices.id,
	entryId: invoices.entryId,
	revenueId: invoices.receiptId,
	issueDate: invoices.issueDate,
	amountCents: invoices.amountCents,
	taxRateBps: invoices.taxRateBps,
	number: invoices.number,
	version: invoices.version,
};

/** The same sum the received totals use (see docs/ai/arquitetura.md). */
const invoicedSum = sql<number>`coalesce(sum(${invoices.amountCents}), 0)`.mapWith(
	Number,
);

interface SourceColumns {
	entryId: string | null;
	revenueId: string | null;
}

/** The table's check guarantees exactly one of the two. */
function sourceOf({ entryId, revenueId }: SourceColumns): InvoiceSource {
	return entryId === null
		? { of: "other", revenueId: revenueId ?? "" }
		: { of: "entry", entryId };
}

function withSource<Row extends SourceColumns>(row: Row) {
	const { entryId, revenueId, ...invoice } = row;
	return { ...invoice, source: sourceOf({ entryId, revenueId }) };
}

function rowOf(clinicId: string, { source, ...invoice }: NewInvoice) {
	return {
		...invoice,
		clinicId,
		entryId: source.of === "entry" ? source.entryId : null,
		receiptId: source.of === "other" ? source.revenueId : null,
		version: 1,
	};
}

function isOf(source: InvoiceSource): SQL {
	return source.of === "entry"
		? eq(invoices.entryId, source.entryId)
		: eq(invoices.receiptId, source.revenueId);
}

const payerJoin = and(
	eq(payers.id, receipts.payerId),
	eq(payers.clinicId, receipts.clinicId),
);

/** What was invoiced per entry, or per other revenue, as a subquery to join. */
function invoicedPer(
	db: Db,
	clinicId: string,
	column: typeof invoices.entryId | typeof invoices.receiptId,
) {
	return db
		.select({ sourceId: column, totalCents: invoicedSum.as("invoiced_cents") })
		.from(invoices)
		.where(and(eq(invoices.clinicId, clinicId), isNotNull(column)))
		.groupBy(column)
		.as("invoiced");
}

async function pendingEntries(
	db: Db,
	clinicId: string,
	onOrBefore: string,
): Promise<PendingInvoice[]> {
	const invoiced = invoicedPer(db, clinicId, invoices.entryId);
	const rows = await db
		.select({
			id: entries.id,
			date: entries.date,
			amountCents: entries.amountCents,
			invoicedCents: invoiced.totalCents,
			...entryNameColumns,
		})
		.from(entries)
		.innerJoin(patients, entryJoins.patient)
		.leftJoin(procedures, entryJoins.procedure)
		.leftJoin(invoiced, eq(invoiced.sourceId, entries.id))
		.where(
			and(
				eq(entries.clinicId, clinicId),
				eq(entries.hasInvoice, true),
				lte(entries.date, onOrBefore),
				or(isNull(invoiced.totalCents), gt(entries.amountCents, invoiced.totalCents)),
			),
		);
	return rows.map((row) => ({
		source: { of: "entry", entryId: row.id },
		who: row.patientName,
		what: row.procedureName,
		date: row.date,
		amountCents: row.amountCents,
		invoicedCents: Number(row.invoicedCents ?? 0),
	}));
}

async function pendingRevenues(db: Db, clinicId: string): Promise<PendingInvoice[]> {
	const invoiced = invoicedPer(db, clinicId, invoices.receiptId);
	const rows = await db
		.select({
			id: receipts.id,
			who: payers.name,
			what: receipts.description,
			date: receipts.date,
			expectedDate: receipts.expectedDate,
			amountCents: receipts.amountCents,
			invoicedCents: invoiced.totalCents,
		})
		.from(receipts)
		.innerJoin(payers, payerJoin)
		.leftJoin(invoiced, eq(invoiced.sourceId, receipts.id))
		.where(
			and(
				eq(receipts.clinicId, clinicId),
				eq(receipts.hasInvoice, true),
				or(isNull(invoiced.totalCents), gt(receipts.amountCents, invoiced.totalCents)),
			),
		);
	return rows.map((row) => ({
		source: { of: "other", revenueId: row.id },
		who: row.who,
		what: row.what,
		date: row.expectedDate ?? row.date ?? "",
		amountCents: row.amountCents,
		invoicedCents: Number(row.invoicedCents ?? 0),
	}));
}

export function createInvoiceRepository(db: Db): InvoiceRepository {
	const byId = (clinicId: string, invoiceId: string) =>
		and(eq(invoices.clinicId, clinicId), eq(invoices.id, invoiceId));

	return {
		async insert(clinicId, invoice) {
			await rejecting(
				"unique",
				"Esta nota já foi gravada. Recarregue a página para conferir.",
				() => db.insert(invoices).values(rowOf(clinicId, invoice)),
			);
		},
		async findById(clinicId, invoiceId) {
			const [row] = await db
				.select(columns)
				.from(invoices)
				.where(byId(clinicId, invoiceId));
			return row ? withSource(row) : null;
		},
		async list(clinicId, filter) {
			const wanted =
				"of" in filter
					? isOf(filter)
					: between(invoices.issueDate, filter.from, filter.to);
			const rows = await db
				.select({
					...columns,
					...entryNameColumns,
					payerName: payers.name,
					description: receipts.description,
				})
				.from(invoices)
				.leftJoin(
					entries,
					and(
						eq(entries.id, invoices.entryId),
						eq(entries.clinicId, invoices.clinicId),
					),
				)
				.leftJoin(patients, entryJoins.patient)
				.leftJoin(procedures, entryJoins.procedure)
				.leftJoin(
					receipts,
					and(
						eq(receipts.id, invoices.receiptId),
						eq(receipts.clinicId, invoices.clinicId),
					),
				)
				.leftJoin(payers, payerJoin)
				.where(and(eq(invoices.clinicId, clinicId), wanted))
				.orderBy(asc(invoices.issueDate), asc(invoices.id));
			return rows.map((row): InvoiceListItem => {
				const { patientName, procedureName, payerName, description, ...invoice } = row;
				return {
					...withSource(invoice),
					who: patientName ?? payerName ?? "—",
					what: procedureName ?? description,
				};
			});
		},
		async listForStatement(clinicId, { from, to }) {
			return db
				.select({
					issueDate: invoices.issueDate,
					amountCents: invoices.amountCents,
					taxRateBps: invoices.taxRateBps,
				})
				.from(invoices)
				.where(
					and(eq(invoices.clinicId, clinicId), between(invoices.issueDate, from, to)),
				);
		},
		async listPending(clinicId, onOrBefore) {
			const [ofEntries, ofRevenues] = await Promise.all([
				pendingEntries(db, clinicId, onOrBefore),
				pendingRevenues(db, clinicId),
			]);
			return [...ofEntries, ...ofRevenues].sort((a, b) => a.date.localeCompare(b.date));
		},
		async totalOf(clinicId, source) {
			const rows = await db
				.select({ amountCents: invoices.amountCents })
				.from(invoices)
				.where(and(eq(invoices.clinicId, clinicId), isOf(source)));
			return {
				count: rows.length,
				amountCents: rows.reduce((total, row) => total + row.amountCents, 0),
			};
		},
		async update(clinicId, invoiceId, changes, expectedVersion) {
			const saved = await db
				.update(invoices)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(and(byId(clinicId, invoiceId), eq(invoices.version, expectedVersion)))
				.returning({ id: invoices.id });
			return saved.length > 0;
		},
		async delete(clinicId, invoiceId) {
			await db.delete(invoices).where(byId(clinicId, invoiceId));
		},
	};
}
