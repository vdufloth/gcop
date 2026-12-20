import { yearFromSearch } from "../../../components/month-labels.ts";
import { monthFromSearch } from "../../../components/month-search.ts";
import { type YearMonth, yearOf } from "../../../core/domain/dates.ts";

/** The address of the fixed costs screen. */
export interface FixedCostsSearch {
	year?: number;
	/** The month the one-month layout opens on (the link from the month statement). */
	month?: YearMonth;
}

/**
 * Reads the address, dropping whatever is malformed.
 *
 * Example: `fixedCostsSearch({ year: "2026", month: "x" })` → `{ year: 2026, month: undefined }`.
 */
export function fixedCostsSearch(search: Record<string, unknown>): FixedCostsSearch {
	return { year: yearFromSearch(search), month: monthFromSearch(search) };
}

/**
 * The year the screen loads. A month names its own year, whatever year came
 * with it: `?year=2025&month=2026-11` opens 2026. Undefined: the current year.
 *
 * Example: `yearToLoad({ year: 2025, month: "2026-11" })` → `2026`.
 */
export function yearToLoad(search: FixedCostsSearch): number | undefined {
	return search.month ? yearOf(search.month) : search.year;
}
