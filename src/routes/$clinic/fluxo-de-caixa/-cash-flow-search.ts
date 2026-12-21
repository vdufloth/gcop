import {
	isKnownMonth,
	isKnownYear,
	type YearMonth,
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

/** The year to load: the month's when there is one, else the year asked. */
export function yearToLoad(search: CashFlowSearch): number | undefined {
	return search.month ? Number(search.month.slice(0, 4)) : search.year;
}
