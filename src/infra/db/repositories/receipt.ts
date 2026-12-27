import { and, asc, between, eq, isNotNull, type SQL } from "drizzle-orm";
import type {
	NewReceipt,
	ReceiptFilter,
	ReceiptListItem,
	ReceiptRecord,
	ReceiptRepository,
	ReceiptSource,
	StatementReceipt,
} from "../../../core/ports/receipt.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import {
	entries,
	partners,
	patients,
	payers,
	paymentMethods,
	procedures,
	receipts,
} from "../schema.ts";
import {
	entryJoins,
	entryNameColumns,
	receiptsOfEntriesPaidIn,
	receivedPerEntry,
	receivedSum,
} from "./revenue-sql.ts";

const columns = {
	id: receipts.id,
	date: receipts.date,
	amountCents: receipts.amountCents,
	paymentMethodId: receipts.paymentMethodId,
	notes: receipts.notes,
	version: receipts.version,
	terms: {
		partnerId: receipts.partnerId,
		commissionRateBps: receipts.commissionRateBps,
	},
};

/** The conditions of a filter, always starting with the clinic. Only money that arrived. */
function conditionsOf(clinicId: string, filter: ReceiptFilter): SQL[] {
	const conditions: SQL[] = [eq(receipts.clinicId, clinicId), isNotNull(receipts.date)];
	if (filter.from !== undefined && filter.to !== undefined) {
		conditions.push(between(receipts.date, filter.from, filter.to));
	}
	if (filter.entryId !== undefined)
		conditions.push(eq(receipts.entryId, filter.entryId));
	return conditions;
}

/** Narrows the received totals to the entries the filter's receipts belong to. */
function entriesOf(db: Db, clinicId: string, filter: ReceiptFilter): SQL | undefined {
	if (filter.entryId !== undefined) return eq(receipts.entryId, filter.entryId);
	if (filter.from === undefined || filter.to === undefined) return undefined;
	return receiptsOfEntriesPaidIn(db, clinicId, { from: filter.from, to: filter.to });
}

/**
 * Receipts with where they came from (the entry with its names and its total
 * received, or the payer), all within the clinic. The partner is the one
 * frozen on the receipt.
 */
function selectListItems(db: Db, clinicId: string, filter: ReceiptFilter) {
	const received = receivedPerEntry(db, clinicId, entriesOf(db, clinicId, filter));
	const inClinic = (
		table: typeof entries | typeof payers | typeof partners | typeof paymentMethods,
	) => eq(table.clinicId, receipts.clinicId);
	return db
		.select({
			...columns,
			paymentMethodName: paymentMethods.name,
			partnerName: partners.name,
			entryId: receipts.entryId,
			entryDate: entries.date,
			entryAmountCents: entries.amountCents,
			entryReceivedCents: received.totalCents,
			...entryNameColumns,
			payerId: receipts.payerId,
			payerName: payers.name,
			description: receipts.description,
			expectedDate: receipts.expectedDate,
			hasInvoice: receipts.hasInvoice,
		})
		.from(receipts)
		.leftJoin(entries, and(eq(entries.id, receipts.entryId), inClinic(entries)))
		.leftJoin(patients, entryJoins.patient)
		.leftJoin(procedures, entryJoins.procedure)
		.leftJoin(payers, and(eq(payers.id, receipts.payerId), inClinic(payers)))
		.leftJoin(partners, and(eq(partners.id, receipts.partnerId), inClinic(partners)))
		.leftJoin(
			paymentMethods,
			and(eq(paymentMethods.id, receipts.paymentMethodId), inClinic(paymentMethods)),
		)
		.leftJoin(received, eq(received.entryId, receipts.entryId));
}

/**
 * Whether the money of a row arrived. The queries here already ask for it
 * (`conditionsOf`); this tells the compiler, since the column is null for other
 * revenue still expected.
 */
function hasArrived<Row extends { date: string | null }>(
	row: Row,
): row is Row & { date: string } {
	return row.date !== null;
}

type ListRow = Awaited<ReturnType<typeof selectListItems>>[number] & { date: string };

/** The table's checks and foreign keys guarantee one of the two sources. */
function sourceOf(row: ListRow): ReceiptSource {
	if (row.entryId !== null) {
		return {
			of: "entry",
			entryId: row.entryId,
			entry: {
				date: row.entryDate ?? row.date,
				amountCents: row.entryAmountCents ?? 0,
				receivedCents: Number(row.entryReceivedCents ?? 0),
				patientName: row.patientName ?? "—",
				procedureName: row.procedureName,
			},
		};
	}
	return {
		of: "other",
		payerId: row.payerId ?? "",
		payerName: row.payerName ?? "—",
		description: row.description,
		expectedDate: row.expectedDate,
		hasInvoice: row.hasInvoice ?? false,
	};
}

function listItemOf(row: ListRow): ReceiptListItem {
	const { id, date, amountCents, paymentMethodId, notes, version, terms } = row;
	const { paymentMethodName, partnerName } = row;
	return {
		id,
		date,
		amountCents,
		paymentMethodId,
		notes,
		version,
		terms,
		paymentMethodName,
		partnerName,
		source: sourceOf(row),
	};
}

/** The receipt as the table stores it: the terms are two columns. */
function rowOf(clinicId: string, { terms, ...receipt }: NewReceipt) {
	return { ...receipt, ...terms, clinicId, version: 1 };
}

export function createReceiptRepository(db: Db): ReceiptRepository {
	const byId = (clinicId: string, receiptId: string) =>
		and(
			eq(receipts.clinicId, clinicId),
			eq(receipts.id, receiptId),
			isNotNull(receipts.entryId),
		);
	const ofEntry = (clinicId: string, entryId: string) =>
		and(eq(receipts.clinicId, clinicId), eq(receipts.entryId, entryId));

	return {
		async insert(clinicId, receipt) {
			await rejecting(
				"unique",
				"Este recebimento já foi gravado. Recarregue a página para conferir.",
				() => db.insert(receipts).values(rowOf(clinicId, receipt)),
			);
		},
		async findById(clinicId, receiptId) {
			const [row] = await db
				.select({ ...columns, entryId: receipts.entryId })
				.from(receipts)
				.where(byId(clinicId, receiptId));
			if (!row || row.entryId === null || !hasArrived(row)) return null;
			const record: ReceiptRecord = { ...row, entryId: row.entryId };
			return record;
		},
		async list(clinicId, filter) {
			const rows = await selectListItems(db, clinicId, filter)
				.where(and(...conditionsOf(clinicId, filter)))
				.orderBy(asc(receipts.date), asc(receipts.id));
			return rows.filter(hasArrived).map(listItemOf);
		},
		async listForStatement(clinicId, { from, to }) {
			const { notes: _notes, version: _version, ...lean } = columns;
			const rows = await db
				.select({ ...lean, entryId: receipts.entryId })
				.from(receipts)
				.where(and(eq(receipts.clinicId, clinicId), between(receipts.date, from, to)))
				.orderBy(asc(receipts.date), asc(receipts.id));
			return rows.filter(hasArrived).map(
				({ entryId, ...receipt }): StatementReceipt => ({
					...receipt,
					source: entryId === null ? "other" : "entry",
				}),
			);
		},
		async update(clinicId, receiptId, changes, expectedVersion) {
			const saved = await db
				.update(receipts)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(and(byId(clinicId, receiptId), eq(receipts.version, expectedVersion)))
				.returning({ id: receipts.id });
			return saved.length > 0;
		},
		async delete(clinicId, receiptId) {
			await db.delete(receipts).where(byId(clinicId, receiptId));
		},
		async receivedFor(clinicId, entryId) {
			const [row] = await db
				.select({ total: receivedSum })
				.from(receipts)
				.where(ofEntry(clinicId, entryId));
			return row?.total ?? 0;
		},
		async countFor(clinicId, entryId) {
			return db.$count(receipts, ofEntry(clinicId, entryId));
		},
	};
}
