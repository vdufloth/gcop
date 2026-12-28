import {
	and,
	asc,
	between,
	count,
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
	appointments,
	invoices,
	patients,
	payers,
	procedures,
	receipts,
} from "../schema.ts";
import { appointmentJoins, appointmentNameColumns } from "./revenue-sql.ts";

const columns = {
	id: invoices.id,
	appointmentId: invoices.appointmentId,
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
	appointmentId: string | null;
	revenueId: string | null;
}

/** The table's check guarantees exactly one of the two. */
function sourceOf({ appointmentId, revenueId }: SourceColumns): InvoiceSource {
	return appointmentId === null
		? { of: "other", revenueId: revenueId ?? "" }
		: { of: "appointment", appointmentId };
}

function withSource<Row extends SourceColumns>(row: Row) {
	const { appointmentId, revenueId, ...invoice } = row;
	return { ...invoice, source: sourceOf({ appointmentId, revenueId }) };
}

function rowOf(clinicId: string, { source, ...invoice }: NewInvoice) {
	return {
		...invoice,
		clinicId,
		appointmentId: source.of === "appointment" ? source.appointmentId : null,
		receiptId: source.of === "other" ? source.revenueId : null,
		version: 1,
	};
}

function isOf(source: InvoiceSource): SQL {
	return source.of === "appointment"
		? eq(invoices.appointmentId, source.appointmentId)
		: eq(invoices.receiptId, source.revenueId);
}

const payerJoin = and(
	eq(payers.id, receipts.payerId),
	eq(payers.clinicId, receipts.clinicId),
);

/** What was invoiced per appointment, or per other revenue, as a subquery to join. */
function invoicedPer(
	db: Db,
	clinicId: string,
	column: typeof invoices.appointmentId | typeof invoices.receiptId,
) {
	return db
		.select({ sourceId: column, totalCents: invoicedSum.as("invoiced_cents") })
		.from(invoices)
		.where(and(eq(invoices.clinicId, clinicId), isNotNull(column)))
		.groupBy(column)
		.as("invoiced");
}

type Invoiced = ReturnType<typeof invoicedPer>;

/** Appointments that happened, marked as having an invoice, and not covered yet. */
function appointmentIsPending(
	clinicId: string,
	onOrBefore: string,
	invoiced: Invoiced,
): SQL | undefined {
	return and(
		eq(appointments.clinicId, clinicId),
		eq(appointments.hasInvoice, true),
		lte(appointments.date, onOrBefore),
		or(isNull(invoiced.totalCents), gt(appointments.amountCents, invoiced.totalCents)),
	);
}

/** Other revenue (the receipts with a payer), received or not, not covered yet. */
function revenueIsPending(clinicId: string, invoiced: Invoiced): SQL | undefined {
	return and(
		eq(receipts.clinicId, clinicId),
		isNotNull(receipts.payerId),
		eq(receipts.hasInvoice, true),
		or(isNull(invoiced.totalCents), gt(receipts.amountCents, invoiced.totalCents)),
	);
}

async function pendingAppointments(
	db: Db,
	clinicId: string,
	onOrBefore: string,
): Promise<PendingInvoice[]> {
	const invoiced = invoicedPer(db, clinicId, invoices.appointmentId);
	const rows = await db
		.select({
			id: appointments.id,
			date: appointments.date,
			amountCents: appointments.amountCents,
			invoicedCents: invoiced.totalCents,
			...appointmentNameColumns,
		})
		.from(appointments)
		.innerJoin(patients, appointmentJoins.patient)
		.leftJoin(procedures, appointmentJoins.procedure)
		.leftJoin(invoiced, eq(invoiced.sourceId, appointments.id))
		.where(appointmentIsPending(clinicId, onOrBefore, invoiced));
	return rows.map((row) => ({
		source: { of: "appointment", appointmentId: row.id },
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
		.where(revenueIsPending(clinicId, invoiced));
	return rows.map((row) => ({
		source: { of: "other", revenueId: row.id },
		who: row.who,
		what: row.what,
		date: row.expectedDate ?? row.date ?? "",
		amountCents: row.amountCents,
		invoicedCents: Number(row.invoicedCents ?? 0),
	}));
}

/** The same rows as `listPending`, counted by the database and without the names. */
async function countPending(
	db: Db,
	clinicId: string,
	onOrBefore: string,
): Promise<number> {
	const ofAppointments = invoicedPer(db, clinicId, invoices.appointmentId);
	const ofRevenues = invoicedPer(db, clinicId, invoices.receiptId);
	const [[pendingOnes], [pendingOthers]] = await Promise.all([
		db
			.select({ total: count() })
			.from(appointments)
			.leftJoin(ofAppointments, eq(ofAppointments.sourceId, appointments.id))
			.where(appointmentIsPending(clinicId, onOrBefore, ofAppointments)),
		db
			.select({ total: count() })
			.from(receipts)
			.leftJoin(ofRevenues, eq(ofRevenues.sourceId, receipts.id))
			.where(revenueIsPending(clinicId, ofRevenues)),
	]);
	return Number(pendingOnes?.total ?? 0) + Number(pendingOthers?.total ?? 0);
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
					...appointmentNameColumns,
					payerName: payers.name,
					description: receipts.description,
				})
				.from(invoices)
				.leftJoin(
					appointments,
					and(
						eq(appointments.id, invoices.appointmentId),
						eq(appointments.clinicId, invoices.clinicId),
					),
				)
				.leftJoin(patients, appointmentJoins.patient)
				.leftJoin(procedures, appointmentJoins.procedure)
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
			const [ofAppointments, ofRevenues] = await Promise.all([
				pendingAppointments(db, clinicId, onOrBefore),
				pendingRevenues(db, clinicId),
			]);
			return [...ofAppointments, ...ofRevenues].sort((a, b) =>
				a.date.localeCompare(b.date),
			);
		},
		countPending: (clinicId, onOrBefore) => countPending(db, clinicId, onOrBefore),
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
