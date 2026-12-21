import { defaultResultCategory, OTHER_EXPENSES } from "./chart-of-accounts.ts";
import { addMonths, type IsoDate, lastDayOf, type YearMonth } from "./dates.ts";
import { MAX_DUE_DAY } from "./expense-series.ts";
import { type FixedCost, fixedCostCell, isActiveIn } from "./fixed-cost.ts";
import type { Cents } from "./money.ts";
import { searchKey } from "./text.ts";

/*
 * Temporary (phase 11): turns the old fixed costs (a standard amount, an
 * active period and amounts typed per month) into expenses, one per month
 * with an amount, so no month's total changes. Removed with the old tables.
 */

export interface LegacyFixedCost extends FixedCost {
	description: string;
	category: string | null;
}

export interface ConvertedSeries {
	/** The fixed cost it comes from. */
	sourceId: string;
	description: string;
	category: string;
	amountCents: Cents;
	dueDay: number;
	startMonth: YearMonth;
	endMonth: YearMonth | null;
	/** The last month generated (`seriesHorizon` or its end). */
	generatedUntil: YearMonth;
}

export interface ConvertedExpense {
	sourceId: string;
	description: string;
	category: string;
	month: YearMonth;
	amountCents: Cents;
	dueDate: IsoDate;
	paidDate: IsoDate | null;
	/** True when it belongs to the series of the same `sourceId`. */
	inSeries: boolean;
}

export interface FixedCostConversion {
	/** Category names in use, each once (case and accents ignored), in first-use order. */
	categories: string[];
	series: ConvertedSeries[];
	expenses: ConvertedExpense[];
}

export interface ConversionOptions {
	/** Months before it are past: their expenses come out paid on the due date. */
	currentMonth: YearMonth;
	/** The last month generated for a cost without an end. */
	horizon: YearMonth;
	/** Where a cost without a first month starts (it used to count "since always"). */
	openStart: YearMonth;
}

/**
 * The category name a fixed cost becomes: the default one of the same name
 * when there is one that counts in the result, the typed text otherwise, and
 * `OTHER_EXPENSES` when it had none.
 */
function categoryOf(cost: LegacyFixedCost): string {
	const typed = cost.category?.trim();
	if (!typed) return OTHER_EXPENSES;
	return defaultResultCategory(typed) ?? typed;
}

/** The months a cost may have an amount in, in order. */
function monthsOf(cost: LegacyFixedCost, options: ConversionOptions): YearMonth[] {
	const months = new Set<YearMonth>(cost.overrides.keys());
	if (cost.defaultCents !== null && cost.defaultCents > 0) {
		const start = cost.activeFrom ?? options.openStart;
		const end =
			cost.activeUntil !== null && cost.activeUntil < options.horizon
				? cost.activeUntil
				: options.horizon;
		for (let month = start; month <= end; month = addMonths(month, 1))
			months.add(month);
	}
	return [...months].sort();
}

/** A cost with a standard amount still counting in the current month goes on recurring. */
function seriesOf(
	cost: LegacyFixedCost,
	category: string,
	options: ConversionOptions,
): ConvertedSeries | null {
	if (cost.defaultCents === null || cost.defaultCents === 0) return null;
	if (!isActiveIn(cost, options.currentMonth)) {
		if (cost.activeFrom === null || cost.activeFrom <= options.currentMonth)
			return null;
	}
	const endMonth = cost.activeUntil;
	return {
		sourceId: cost.id,
		description: cost.description,
		category,
		amountCents: cost.defaultCents,
		dueDay: MAX_DUE_DAY,
		startMonth: cost.activeFrom ?? options.openStart,
		endMonth,
		generatedUntil:
			endMonth !== null && endMonth < options.horizon ? endMonth : options.horizon,
	};
}

/**
 * Every fixed cost as expenses: one per month with an amount (typed, or the
 * standard one in the active period), due on the last day of the month, paid
 * on that day when the month is before `currentMonth`. A cost still counting
 * now also becomes a recurring expense (`ConvertedSeries`), and its months
 * inside the series period belong to it. Zero makes no expense.
 *
 * Example: rent of 100,00 since "2026-01", converted in "2026-12" with horizon
 * "2027-12" → 24 expenses (11 paid) and one series.
 */
export function convertFixedCosts(
	costs: readonly LegacyFixedCost[],
	options: ConversionOptions,
): FixedCostConversion {
	const categories = new Map<string, string>();
	const series: ConvertedSeries[] = [];
	const expenses: ConvertedExpense[] = [];
	for (const cost of costs) {
		const category = categoryOf(cost);
		const key = searchKey(category);
		if (!categories.has(key)) categories.set(key, category);
		const shared = categories.get(key) as string;
		const recurring = seriesOf(cost, shared, options);
		if (recurring) series.push(recurring);
		for (const month of monthsOf(cost, options)) {
			const { amountCents } = fixedCostCell(cost, month);
			if (amountCents <= 0) continue;
			const dueDate = lastDayOf(month);
			expenses.push({
				sourceId: cost.id,
				description: cost.description,
				category: shared,
				month,
				amountCents,
				dueDate,
				paidDate: month < options.currentMonth ? dueDate : null,
				inSeries:
					recurring !== null &&
					month >= recurring.startMonth &&
					(recurring.endMonth === null || month <= recurring.endMonth),
			});
		}
	}
	return { categories: [...categories.values()], series, expenses };
}
