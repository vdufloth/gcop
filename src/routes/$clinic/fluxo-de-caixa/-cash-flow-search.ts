import {
	isKnownMonth,
	isKnownYear,
	type YearMonth,
	yearOf,
} from "../../../core/domain/dates.ts";

/** "Por grupo" (groups closed, each opens) or "Geral" (every category open). */
export type CashFlowView = "groups" | "all";

export interface CashFlowSearch {
	year?: number;
	/** Opens on this month (the stacked view of phones), and its year. */
	month?: YearMonth;
	view?: CashFlowView;
}

/**
 * The cash flow's URL: year, month and view; anything malformed is dropped.
 *
 * Example: `cashFlowSearch({ year: "2027", view: "all" })` → `{ year: 2027, view: "all" }`.
 */
export function cashFlowSearch(search: Record<string, unknown>): CashFlowSearch {
	const year = Number(search.year);
	return {
		year: Number.isInteger(year) && isKnownYear(year) ? year : undefined,
		month:
			typeof search.month === "string" && isKnownMonth(search.month)
				? search.month
				: undefined,
		view: search.view === "all" ? "all" : undefined,
	};
}

/**
 * The month the stacked view shows: the one in the URL, the current one, or
 * January.
 *
 * Example: `monthToShow({ year: 2026 }, "2027-03")` → `"2026-01"`.
 */
export function monthToShow(
	{ year, month }: CashFlowSearch,
	currentMonth: YearMonth,
): YearMonth {
	if (month) return month;
	if (year === undefined || year === yearOf(currentMonth)) return currentMonth;
	return `${year}-01`;
}

/**
 * Whether two addresses open the same screen: the year alone and one of its
 * months may be the same one.
 *
 * Example: `isSameCashFlow({ year: 2027 }, { month: "2027-03" }, "2027-03")` → `true`.
 */
export function isSameCashFlow(
	one: CashFlowSearch,
	other: CashFlowSearch,
	currentMonth: YearMonth,
): boolean {
	return (
		one.view === other.view &&
		monthToShow(one, currentMonth) === monthToShow(other, currentMonth)
	);
}

/** The year to load: the month's when there is one, else the year asked. */
export function yearToLoad(search: CashFlowSearch): number | undefined {
	return search.month ? Number(search.month.slice(0, 4)) : search.year;
}
