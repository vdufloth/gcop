import { and, between, eq, sql } from "drizzle-orm";
import type { ReceiptRepository } from "../../../core/ports/receipt.ts";
import type { Db } from "../client.ts";
import { entries, receipts } from "../schema.ts";

export function createReceiptRepository(db: Db): ReceiptRepository {
	return {
		async insert(clinicId, receipt) {
			await db.insert(receipts).values({ ...receipt, clinicId });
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
				.innerJoin(entries, eq(entries.id, receipts.entryId))
				.where(and(eq(receipts.clinicId, clinicId), between(receipts.date, from, to)));
			return rows.map(({ date, amountCents, ...entry }) => ({
				date,
				amountCents,
				entry,
			}));
		},
	};
}
