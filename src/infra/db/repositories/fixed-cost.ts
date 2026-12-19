import { eq } from "drizzle-orm";
import type { FixedCost } from "../../../core/domain/fixed-cost.ts";
import type { FixedCostRepository } from "../../../core/ports/fixed-cost.ts";
import type { Db } from "../client.ts";
import { fixedCostOverrides, fixedCosts } from "../schema.ts";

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
	};
}
