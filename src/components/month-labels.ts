import { formatMonth, type YearMonth } from "../core/domain/dates.ts";

/**
 * The name of a month without the year, capitalized, for headings and month
 * selectors within one year.
 *
 * Example: `monthName("2027-03")` → `"Março"`.
 */
export function monthName(month: YearMonth): string {
	const name = formatMonth(month).split(" ")[0] ?? "";
	return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * Three-letter month, for narrow table headers.
 *
 * Example: `shortMonth("2027-03")` → `"Mar"`.
 */
export function shortMonth(month: YearMonth): string {
	return monthName(month).slice(0, 3);
}

/**
 * Short month with a two-digit year, for periods.
 *
 * Example: `shortMonthYear("2027-03")` → `"mar/27"`.
 */
export function shortMonthYear(month: YearMonth): string {
	return `${shortMonth(month).toLowerCase()}/${month.slice(2, 4)}`;
}

/** The first and the last year the year picker goes to (as the month pickers). */
export const YEAR_RANGE = { first: 2000, last: 2099 };

/**
 * The `year` of a yearly screen's URL (`?year=2027`), or undefined when it is
 * absent or out of range; the server then takes the clinic's current year.
 *
 * Example: `yearFromSearch({ year: "2027" })` → `2027`.
 */
export function yearFromSearch(search: Record<string, unknown>): number | undefined {
	const year = Number(search.year);
	const known =
		Number.isInteger(year) && year >= YEAR_RANGE.first && year <= YEAR_RANGE.last;
	return known ? year : undefined;
}
