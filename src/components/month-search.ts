import {
	addMonths,
	FIRST_MONTH,
	isYearMonth,
	LAST_MONTH,
	type YearMonth,
} from "../core/domain/dates.ts";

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

/** The first and the last month the month picker goes to. */
export const MONTH_RANGE = { first: FIRST_MONTH, last: LAST_MONTH };

/**
 * The month `count` months away, kept within `MONTH_RANGE`.
 *
 * Example: `stepMonth("2027-01", -1)` → `"2026-12"`.
 */
export function stepMonth(month: YearMonth, count: number): YearMonth {
	const moved = addMonths(month, count);
	if (moved < MONTH_RANGE.first) return MONTH_RANGE.first;
	if (moved > MONTH_RANGE.last) return MONTH_RANGE.last;
	return moved;
}

/** What a month field holds, as a month of the range; null when it is not one. */
export function pickedMonth(value: string): YearMonth | null {
	if (!isYearMonth(value)) return null;
	return value < MONTH_RANGE.first || value > MONTH_RANGE.last ? null : value;
}
