import { and, between, eq, sql } from "drizzle-orm";
import type { EntryRepository } from "../../../core/ports/entry.ts";
import type { Db } from "../client.ts";
import { entries, receipts } from "../schema.ts";

export function createEntryRepository(db: Db): EntryRepository {
	return {
		async insert(clinicId, entry) {
			await db.insert(entries).values({ ...entry, clinicId });
		},
		async findById(clinicId, entryId) {
			const [row] = await db
				.select()
				.from(entries)
				.where(and(eq(entries.clinicId, clinicId), eq(entries.id, entryId)));
			return row ?? null;
		},
		async listWithReceived(clinicId, from, to) {
			return db
				.select({
					id: entries.id,
					kind: entries.kind,
					date: entries.date,
					partnerId: entries.partnerId,
					amountCents: entries.amountCents,
					hasInvoice: entries.hasInvoice,
					taxRateBps: entries.taxRateBps,
					commissionRateBps: entries.commissionRateBps,
					materialCents: entries.materialCents,
					receivedCents: sql<number>`coalesce(sum(${receipts.amountCents}), 0)`.mapWith(
						Number,
					),
				})
				.from(entries)
				.leftJoin(receipts, eq(receipts.entryId, entries.id))
				.where(and(eq(entries.clinicId, clinicId), between(entries.date, from, to)))
				.groupBy(entries.id);
		},
	};
}
