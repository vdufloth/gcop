import { type AnyColumn, and, asc, between, eq, type SQL, sql } from "drizzle-orm";
import type {
	ReceiptFilter,
	ReceiptListItem,
	ReceiptRepository,
} from "../../../core/ports/receipt.ts";
import type { Db } from "../client.ts";
import {
	entries,
	partners,
	patients,
	payers,
	paymentMethods,
	procedures,
	receipts,
} from "../schema.ts";

const columns = {
	id: receipts.id,
	entryId: receipts.entryId,
	date: receipts.date,
	amountCents: receipts.amountCents,
	paymentMethodId: receipts.paymentMethodId,
	notes: receipts.notes,
};

const listItemColumns = {
	...columns,
	paymentMethodName: paymentMethods.name,
	entry: {
		kind: entries.kind,
		date: entries.date,
		amountCents: entries.amountCents,
		patientName: patients.name,
		payerName: payers.name,
		procedureName: procedures.name,
		description: entries.description,
		partnerId: entries.partnerId,
		partnerName: partners.name,
		hasInvoice: entries.hasInvoice,
		taxRateBps: entries.taxRateBps,
		commissionRateBps: entries.commissionRateBps,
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

/** Receipts with their entry and the names it points to, all within the clinic. */
function selectListItems(db: Db, conditions: SQL[]) {
	const sameClinic = (table: { clinicId: AnyColumn }) =>
		eq(table.clinicId, receipts.clinicId);
	return db
		.select(listItemColumns)
		.from(receipts)
		.innerJoin(entries, and(eq(entries.id, receipts.entryId), sameClinic(entries)))
		.leftJoin(patients, and(eq(patients.id, entries.patientId), sameClinic(patients)))
		.leftJoin(payers, and(eq(payers.id, entries.payerId), sameClinic(payers)))
		.leftJoin(
			procedures,
			and(eq(procedures.id, entries.procedureId), sameClinic(procedures)),
		)
		.leftJoin(partners, and(eq(partners.id, entries.partnerId), sameClinic(partners)))
		.leftJoin(
			paymentMethods,
			and(eq(paymentMethods.id, receipts.paymentMethodId), sameClinic(paymentMethods)),
		)
		.where(and(...conditions));
}

export function createReceiptRepository(db: Db): ReceiptRepository {
	const byId = (clinicId: string, receiptId: string) =>
		and(eq(receipts.clinicId, clinicId), eq(receipts.id, receiptId));

	return {
		async insert(clinicId, receipt) {
			await db.insert(receipts).values({ ...receipt, clinicId });
		},
		async findById(clinicId, receiptId) {
			const [row] = await db
				.select(columns)
				.from(receipts)
				.where(byId(clinicId, receiptId));
			return row ?? null;
		},
		async list(clinicId, filter) {
			const rows: ReceiptListItem[] = await selectListItems(
				db,
				conditionsOf(clinicId, filter),
			).orderBy(asc(receipts.date), asc(receipts.id));
			return rows;
		},
		async update(clinicId, receiptId, changes) {
			await db.update(receipts).set(changes).where(byId(clinicId, receiptId));
		},
		async delete(clinicId, receiptId) {
			await db.delete(receipts).where(byId(clinicId, receiptId));
		},
		async receivedFor(clinicId, entryId) {
			const [row] = await db
				.select({
					total: sql<number>`coalesce(sum(${receipts.amountCents}), 0)`.mapWith(Number),
				})
				.from(receipts)
				.where(and(eq(receipts.clinicId, clinicId), eq(receipts.entryId, entryId)));
			return row?.total ?? 0;
		},
		async listWithEntry(clinicId, from, to) {
			const rows = await db
				.select({
					date: receipts.date,
					amountCents: receipts.amountCents,
					partnerId: entries.partnerId,
					hasInvoice: entries.hasInvoice,
					taxRateBps: entries.taxRateBps,
					commissionRateBps: entries.commissionRateBps,
				})
				.from(receipts)
				.innerJoin(
					entries,
					and(
						eq(entries.id, receipts.entryId),
						eq(entries.clinicId, receipts.clinicId),
					),
				)
				.where(and(eq(receipts.clinicId, clinicId), between(receipts.date, from, to)));
			return rows.map(({ date, amountCents, ...entry }) => ({
				date,
				amountCents,
				entry,
			}));
		},
	};
}
