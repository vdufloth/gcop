import { and, asc, between, eq, type SQL } from "drizzle-orm";
import type {
	NewReceipt,
	ReceiptFilter,
	ReceiptListItem,
	ReceiptRecord,
	ReceiptRepository,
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
	entryId: receipts.entryId,
	date: receipts.date,
	amountCents: receipts.amountCents,
	paymentMethodId: receipts.paymentMethodId,
	notes: receipts.notes,
	version: receipts.version,
	terms: {
		partnerId: receipts.partnerId,
		hasInvoice: receipts.hasInvoice,
		taxRateBps: receipts.taxRateBps,
		commissionRateBps: receipts.commissionRateBps,
	},
};

/** The conditions of a filter, always starting with the clinic. */
function conditionsOf(clinicId: string, filter: ReceiptFilter): SQL[] {
	const conditions: SQL[] = [eq(receipts.clinicId, clinicId)];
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
 * Receipts with their entry, the names it points to and its total received,
 * all within the clinic. The partner is the one frozen on the receipt.
 */
function selectListItems(db: Db, clinicId: string, filter: ReceiptFilter) {
	const received = receivedPerEntry(db, clinicId, entriesOf(db, clinicId, filter));
	const inClinic = (table: typeof entries | typeof partners | typeof paymentMethods) =>
		eq(table.clinicId, receipts.clinicId);
	return db
		.select({
			...columns,
			paymentMethodName: paymentMethods.name,
			partnerName: partners.name,
			entry: {
				kind: entries.kind,
				date: entries.date,
				amountCents: entries.amountCents,
				receivedCents: received.totalCents,
				description: entries.description,
				...entryNameColumns,
			},
		})
		.from(receipts)
		.innerJoin(entries, and(eq(entries.id, receipts.entryId), inClinic(entries)))
		.leftJoin(patients, entryJoins.patient)
		.leftJoin(payers, entryJoins.payer)
		.leftJoin(procedures, entryJoins.procedure)
		.leftJoin(partners, and(eq(partners.id, receipts.partnerId), inClinic(partners)))
		.leftJoin(
			paymentMethods,
			and(eq(paymentMethods.id, receipts.paymentMethodId), inClinic(paymentMethods)),
		)
		.leftJoin(received, eq(received.entryId, receipts.entryId));
}

/** The receipt as the table stores it: the terms are four columns. */
function rowOf(clinicId: string, { terms, ...receipt }: NewReceipt) {
	return { ...receipt, ...terms, clinicId, version: 1 };
}

export function createReceiptRepository(db: Db): ReceiptRepository {
	const byId = (clinicId: string, receiptId: string) =>
		and(eq(receipts.clinicId, clinicId), eq(receipts.id, receiptId));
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
			const [row]: ReceiptRecord[] = await db
				.select(columns)
				.from(receipts)
				.where(byId(clinicId, receiptId));
			return row ?? null;
		},
		async list(clinicId, filter) {
			const rows = await selectListItems(db, clinicId, filter)
				.where(and(...conditionsOf(clinicId, filter)))
				.orderBy(asc(receipts.date), asc(receipts.id));
			return rows.map(
				(row): ReceiptListItem => ({
					...row,
					entry: { ...row.entry, receivedCents: Number(row.entry.receivedCents ?? 0) },
				}),
			);
		},
		async listForStatement(clinicId, { from, to }) {
			const { notes: _notes, version: _version, ...lean } = columns;
			return db
				.select({ ...lean, entry: { kind: entries.kind } })
				.from(receipts)
				.innerJoin(
					entries,
					and(
						eq(entries.id, receipts.entryId),
						eq(entries.clinicId, receipts.clinicId),
					),
				)
				.where(and(eq(receipts.clinicId, clinicId), between(receipts.date, from, to)))
				.orderBy(asc(receipts.date), asc(receipts.id));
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
