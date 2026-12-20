import { addMonths, FIRST_MONTH, type YearMonth } from "./dates.ts";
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

/**
 * Where the amount of a month comes from: typed for that month ("override"),
 * the item's standard amount ("default"), or nothing ("none": outside the
 * active period, or an item without a standard amount).
 */
export type FixedCostSource = "override" | "default" | "none";

export interface FixedCostCell {
	amountCents: Cents;
	source: FixedCostSource;
}

/**
 * Whether the standard amount applies in `month`: from `activeFrom` to
 * `activeUntil`, both inclusive, each one open when null.
 *
 * Example: `isActiveIn({ activeFrom: "2027-03", activeUntil: null }, "2027-02")` → `false`.
 */
export function isActiveIn(
	cost: Pick<FixedCost, "activeFrom" | "activeUntil">,
	month: YearMonth,
): boolean {
	if (cost.activeFrom !== null && month < cost.activeFrom) return false;
	return cost.activeUntil === null || month <= cost.activeUntil;
}

/**
 * The amount of one item in one month and where it comes from. An amount typed
 * for the month always wins, even outside the active period.
 *
 * Example: `fixedCostCell(rent, "2027-03")` → `{ amountCents: 40_000, source: "override" }`.
 */
export function fixedCostCell(cost: FixedCost, month: YearMonth): FixedCostCell {
	const override = cost.overrides.get(month);
	if (override !== undefined) return { amountCents: override, source: "override" };
	if (cost.defaultCents === null || !isActiveIn(cost, month)) {
		return { amountCents: 0, source: "none" };
	}
	return { amountCents: cost.defaultCents, source: "default" };
}

export function fixedCostFor(cost: FixedCost, month: YearMonth): Cents {
	return fixedCostCell(cost, month).amountCents;
}

export function totalFixedCosts(costs: Iterable<FixedCost>, month: YearMonth): Cents {
	let total = 0;
	for (const cost of costs) total += fixedCostFor(cost, month);
	return total;
}

/**
 * Whether the item counts (or was typed) in a month before `currentMonth`.
 * Such an item cannot be deleted, because the statements of months already
 * past would change; it is ended instead (`activeUntil`).
 *
 * Example: an item with standard amount active from "2027-01", seen in
 * "2027-03" → `true`; the same item active from "2027-03" → `false`.
 */
export function fixedCostHasHistory(cost: FixedCost, currentMonth: YearMonth): boolean {
	for (const month of cost.overrides.keys()) {
		if (month < currentMonth) return true;
	}
	if (cost.defaultCents === null || cost.defaultCents === 0) return false;
	// Without a first month the standard amount reaches back to every past month.
	if (cost.activeFrom === null) return true;
	return cost.activeFrom < currentMonth && isActiveIn(cost, cost.activeFrom);
}

/**
 * How many months before `currentMonth` would count a different total if the
 * items `before` became the items `after`. Zero: the change leaves every past
 * statement as it is. Anything else needs the user's explicit confirmation.
 *
 * Example: ending in "2027-01" an item of 100,00 active since "2026-11", seen
 * in "2027-03" → `2` (January and February lose it).
 */
export function pastMonthsChanged(
	before: Iterable<FixedCost>,
	after: Iterable<FixedCost>,
	currentMonth: YearMonth,
): number {
	const was = [...before];
	const becomes = [...after];
	let changed = 0;
	for (let month = FIRST_MONTH; month < currentMonth; month = addMonths(month, 1)) {
		if (totalFixedCosts(was, month) !== totalFixedCosts(becomes, month)) changed += 1;
	}
	return changed;
}

/**
 * The month at which an edit of the standard amount splits an item in two
 * (the old amount up to the month before, a successor with the new amount
 * from that month on), or null when the edit applies to the item as it is:
 * the amount did not change, the item has no history to protect, or the new
 * amount starts at the item's own first month.
 *
 * Example: an item active since "2026-01" whose amount changes "a partir de"
 * "2027-03", seen in "2027-03" → `"2027-03"`.
 */
export function splitMonthOf(
	cost: FixedCost,
	edit: {
		defaultCents: Cents | null;
		activeFrom: YearMonth | null;
		fromMonth: YearMonth;
	},
	currentMonth: YearMonth,
): YearMonth | null {
	if (edit.defaultCents === cost.defaultCents) return null;
	if (!fixedCostHasHistory(cost, currentMonth)) return null;
	return edit.fromMonth > (edit.activeFrom ?? FIRST_MONTH) ? edit.fromMonth : null;
}

/** The typed amounts of `cost` kept by `keep`. */
export function overridesWhere(
	cost: Pick<FixedCost, "overrides">,
	keep: (month: YearMonth) => boolean,
): Map<YearMonth, Cents> {
	return new Map([...cost.overrides].filter(([month]) => keep(month)));
}
