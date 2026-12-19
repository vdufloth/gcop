import { isYearMonth, type YearMonth } from "../core/domain/dates.ts";

/**
 * The `month` of a monthly list's URL (`?month=2027-03`), or undefined when it
 * is absent or malformed; the server then takes the clinic's current month.
 *
 * Example: `monthFromSearch({ month: "2027-03" })` → `"2027-03"`.
 */
export function monthFromSearch(
	search: Record<string, unknown>,
): YearMonth | undefined {
	return typeof search.month === "string" && isYearMonth(search.month)
		? search.month
		: undefined;
}
