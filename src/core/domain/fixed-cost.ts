import type { YearMonth } from "./dates.ts";
import type { Cents } from "./money.ts";

export interface FixedCost {
	id: string;
	/** Standard monthly amount; null when the cost has no standard value. */
	defaultCents: Cents | null;
	/** First and last months (inclusive) in which the standard amount applies. */
	activeFrom: YearMonth | null;
	activeUntil: YearMonth | null;
	/** Amounts typed for specific months; they win over the standard amount. */
	overrides: ReadonlyMap<YearMonth, Cents>;
}

export function fixedCostFor(cost: FixedCost, month: YearMonth): Cents {
	const override = cost.overrides.get(month);
	if (override !== undefined) return override;
	if (cost.activeFrom !== null && month < cost.activeFrom) return 0;
	if (cost.activeUntil !== null && month > cost.activeUntil) return 0;
	return cost.defaultCents ?? 0;
}

export function totalFixedCosts(costs: Iterable<FixedCost>, month: YearMonth): Cents {
	let total = 0;
	for (const cost of costs) total += fixedCostFor(cost, month);
	return total;
}
