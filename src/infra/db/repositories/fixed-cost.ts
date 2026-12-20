import { and, between, eq, gte } from "drizzle-orm";
import type {
	FixedCostRecord,
	FixedCostRepository,
} from "../../../core/ports/fixed-cost.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { fixedCostOverrides, fixedCosts } from "../schema.ts";

type CostRow = typeof fixedCosts.$inferSelect;
type OverrideRow = typeof fixedCostOverrides.$inferSelect;

function byId(clinicId: string, fixedCostId: string) {
	return and(eq(fixedCosts.clinicId, clinicId), eq(fixedCosts.id, fixedCostId));
}

function overridesOf(clinicId: string, fixedCostId: string) {
	return and(
		eq(fixedCostOverrides.clinicId, clinicId),
		eq(fixedCostOverrides.fixedCostId, fixedCostId),
	);
}

function recordOf(cost: CostRow, overrides: OverrideRow[]): FixedCostRecord {
	return {
		id: cost.id,
		description: cost.description,
		category: cost.category,
		defaultCents: cost.defaultCents,
		activeFrom: cost.activeFrom,
		activeUntil: cost.activeUntil,
		version: cost.version,
		overrides: new Map(overrides.map((row) => [row.month, row.amountCents])),
	};
}

function groupByCost(overrides: OverrideRow[]): Map<string, OverrideRow[]> {
	const byCost = new Map<string, OverrideRow[]>();
	for (const override of overrides) {
		const rows = byCost.get(override.fixedCostId);
		if (rows) rows.push(override);
		else byCost.set(override.fixedCostId, [override]);
	}
	return byCost;
}

export function createFixedCostRepository(db: Db): FixedCostRepository {
	return {
		async list(clinicId) {
			const [costs, overrides] = await Promise.all([
				db.select().from(fixedCosts).where(eq(fixedCosts.clinicId, clinicId)),
				db
					.select()
					.from(fixedCostOverrides)
					.where(eq(fixedCostOverrides.clinicId, clinicId)),
			]);
			const byCost = groupByCost(overrides);
			return costs.map((cost) => recordOf(cost, byCost.get(cost.id) ?? []));
		},
		async findById(clinicId, fixedCostId) {
			const [cost] = await db
				.select()
				.from(fixedCosts)
				.where(byId(clinicId, fixedCostId));
			if (!cost) return null;
			const overrides = await db
				.select()
				.from(fixedCostOverrides)
				.where(overridesOf(clinicId, fixedCostId));
			return recordOf(cost, overrides);
		},
		async insert(clinicId, cost) {
			await rejecting(
				"unique",
				"Este custo fixo já foi gravado. Recarregue a página para conferir.",
				() => db.insert(fixedCosts).values({ ...cost, clinicId, version: 1 }),
			);
		},
		async update(clinicId, fixedCostId, changes, expectedVersion) {
			const saved = await db
				.update(fixedCosts)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(
					and(byId(clinicId, fixedCostId), eq(fixedCosts.version, expectedVersion)),
				)
				.returning({ id: fixedCosts.id });
			return saved.length > 0;
		},
		async delete(clinicId, fixedCostId) {
			// The month amounts go with the item (ON DELETE CASCADE).
			await db.delete(fixedCosts).where(byId(clinicId, fixedCostId));
		},
		async insertOverride(clinicId, override) {
			await rejecting(
				"unique",
				"O valor deste mês foi alterado em outra tela. Recarregue a página.",
				() => db.insert(fixedCostOverrides).values({ ...override, clinicId }),
			);
		},
		async moveOverrides(clinicId, { fromCostId, toCostId, fromMonth }) {
			await db
				.update(fixedCostOverrides)
				.set({ fixedCostId: toCostId })
				.where(
					and(
						overridesOf(clinicId, fromCostId),
						gte(fixedCostOverrides.month, fromMonth),
					),
				);
		},
		async deleteOverrides(clinicId, fixedCostId, months) {
			await db
				.delete(fixedCostOverrides)
				.where(
					and(
						overridesOf(clinicId, fixedCostId),
						between(fixedCostOverrides.month, months.from, months.until),
					),
				);
		},
	};
}
