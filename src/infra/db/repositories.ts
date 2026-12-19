import { and, between, eq, sql } from "drizzle-orm";
import type { FixedCost } from "../../core/domain/fixed-cost.ts";
import type { Repositories } from "../../core/ports/repositories.ts";
import type { Db } from "./client.ts";
import {
	clinics,
	entries,
	fixedCostOverrides,
	fixedCosts,
	memberships,
	partners,
	receipts,
} from "./schema.ts";

const clinicColumns = {
	id: clinics.id,
	slug: clinics.slug,
	name: clinics.name,
	timeZone: clinics.timeZone,
	taxRateBps: clinics.taxRateBps,
	followUpAlertDays: clinics.followUpAlertDays,
};

/** Drizzle implementation of the persistence ports. */
export function createRepositories(db: Db): Repositories {
	return {
		clinics: {
			async findBySlug(slug) {
				const [row] = await db
					.select(clinicColumns)
					.from(clinics)
					.where(eq(clinics.slug, slug));
				return row ?? null;
			},
			async findById(clinicId) {
				const [row] = await db
					.select(clinicColumns)
					.from(clinics)
					.where(eq(clinics.id, clinicId));
				return row ?? null;
			},
			async roleOf(clinicId, userId) {
				const [row] = await db
					.select({ role: memberships.role })
					.from(memberships)
					.where(
						and(eq(memberships.clinicId, clinicId), eq(memberships.userId, userId)),
					);
				return row?.role ?? null;
			},
		},

		partners: {
			async findById(clinicId, partnerId) {
				const [row] = await db
					.select({
						id: partners.id,
						commissionRateBps: partners.commissionRateBps,
						active: partners.active,
					})
					.from(partners)
					.where(and(eq(partners.clinicId, clinicId), eq(partners.id, partnerId)));
				return row ?? null;
			},
		},

		entries: {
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
						receivedCents:
							sql<number>`coalesce(sum(${receipts.amountCents}), 0)`.mapWith(Number),
					})
					.from(entries)
					.leftJoin(receipts, eq(receipts.entryId, entries.id))
					.where(and(eq(entries.clinicId, clinicId), between(entries.date, from, to)))
					.groupBy(entries.id);
			},
		},

		receipts: {
			async insert(clinicId, receipt) {
				await db.insert(receipts).values({ ...receipt, clinicId });
			},
			async receivedFor(clinicId, entryId) {
				const [row] = await db
					.select({
						total: sql<number>`coalesce(sum(${receipts.amountCents}), 0)`.mapWith(
							Number,
						),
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
					.where(
						and(eq(receipts.clinicId, clinicId), between(receipts.date, from, to)),
					);
				return rows.map(({ date, amountCents, ...entry }) => ({
					date,
					amountCents,
					entry,
				}));
			},
		},

		fixedCosts: {
			async list(clinicId) {
				const [costs, overrides] = await Promise.all([
					db.select().from(fixedCosts).where(eq(fixedCosts.clinicId, clinicId)),
					db
						.select()
						.from(fixedCostOverrides)
						.where(eq(fixedCostOverrides.clinicId, clinicId)),
				]);
				const byCost = new Map<string, Map<string, number>>();
				for (const override of overrides) {
					let months = byCost.get(override.fixedCostId);
					if (!months) {
						months = new Map();
						byCost.set(override.fixedCostId, months);
					}
					months.set(override.month, override.amountCents);
				}
				return costs.map(
					(cost): FixedCost => ({
						id: cost.id,
						defaultCents: cost.defaultCents,
						activeFrom: cost.activeFrom,
						activeUntil: cost.activeUntil,
						overrides: byCost.get(cost.id) ?? new Map(),
					}),
				);
			},
		},
	};
}
