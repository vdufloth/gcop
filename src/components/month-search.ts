import {
	addMonths,
	FIRST_MONTH,
	isKnownMonth,
	LAST_MONTH,
	type YearMonth,
	yearOf,
} from "../core/domain/dates.ts";
import { monthName } from "./month-labels.ts";

/**
 * The `month` of a monthly list's URL (`?month=2027-03`), or undefined when it
 * is absent, malformed or outside the years the app works with; the server then takes the clinic's current month.
 *
 * Example: `monthFromSearch({ month: "2027-03" })` → `"2027-03"`.
 */
export function monthFromSearch(
	search: Record<string, unknown>,
): YearMonth | undefined {
	return typeof search.month === "string" && isKnownMonth(search.month)
		? search.month
		: undefined;
}

/** The first and the last month a month field or picker offers. */
export interface MonthRange {
	first: YearMonth;
	last: YearMonth;
}

/** The first and the last month the month picker goes to. */
export const MONTH_RANGE: MonthRange = { first: FIRST_MONTH, last: LAST_MONTH };

/**
 * `month` moved into the range: before it becomes the first month, after it
 * the last.
 *
 * Example: `clampMonth("2027-01", { first: "2027-03", last: "2027-12" })` → `"2027-03"`.
 */
export function clampMonth(month: YearMonth, range: MonthRange): YearMonth {
	if (month < range.first) return range.first;
	if (month > range.last) return range.last;
	return month;
}

/** One choice of the month field's month list: "03" shown as "Março". */
export interface MonthChoice {
	/** Two digits, "01" to "12". */
	value: string;
	label: string;
	/** Outside the range in the year chosen. */
	disabled: boolean;
}

const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) =>
	String(index + 1).padStart(2, "0"),
);

/**
 * The twelve months of `year` for the month list, the ones outside the range
 * disabled.
 *
 * Example: `monthChoices(2027, { first: "2027-03", last: "2099-12" })[0]` →
 * `{ value: "01", label: "Janeiro", disabled: true }`.
 */
export function monthChoices(year: number, range: MonthRange): MonthChoice[] {
	return MONTH_NUMBERS.map((number) => {
		const month = `${year}-${number}`;
		return {
			value: number,
			label: monthName(month),
			disabled: month < range.first || month > range.last,
		};
	});
}

/**
 * The years of the range, in order, for the year list, with the year of the
 * month already chosen when it is outside: a list never hides what it holds.
 *
 * Example: `yearChoices({ first: "2026-11", last: "2027-02" })` → `[2026, 2027]`.
 */
export function yearChoices(range: MonthRange, chosen?: YearMonth): number[] {
	const first = yearOf(range.first);
	const years = Array.from(
		{ length: yearOf(range.last) - first + 1 },
		(_, index) => first + index,
	);
	if (chosen === undefined || years.includes(yearOf(chosen))) return years;
	return [...years, yearOf(chosen)].sort((a, b) => a - b);
}

/** How far around today a month field of a form goes, in years. */
const YEARS_BEFORE = 1;
const YEARS_AFTER = 10;

/**
 * The months a form offers: from last year to ten years ahead, and back to the
 * year of `reach` when it is earlier. Shorter to go through than the app's
 * whole range.
 *
 * Example: `monthsAround("2027-03", "2025-06")` → `{ first: "2025-01", last: "2037-12" }`.
 */
export function monthsAround(today: YearMonth, reach: YearMonth = today): MonthRange {
	const year = yearOf(today);
	const first = Math.min(year - YEARS_BEFORE, yearOf(reach));
	const last = Math.max(year + YEARS_AFTER, yearOf(reach));
	return {
		first: clampMonth(`${first}-01`, MONTH_RANGE),
		last: clampMonth(`${last}-12`, MONTH_RANGE),
	};
}

/**
 * The month after choosing another year (same month) or another month (same
 * year), kept in the range.
 *
 * Example: `withYear("2027-03", 2030, MONTH_RANGE)` → `"2030-03"`;
 * `withMonthNumber("2027-03", "11", MONTH_RANGE)` → `"2027-11"`.
 */
export function withYear(month: YearMonth, year: number, range: MonthRange): YearMonth {
	return clampMonth(`${year}-${month.slice(5, 7)}`, range);
}

export function withMonthNumber(
	month: YearMonth,
	number: string,
	range: MonthRange,
): YearMonth {
	return clampMonth(`${month.slice(0, 4)}-${number}`, range);
}

/**
 * The month `count` months away, kept within `MONTH_RANGE`.
 *
 * Example: `stepMonth("2027-01", -1)` → `"2026-12"`.
 */
export function stepMonth(month: YearMonth, count: number): YearMonth {
	return clampMonth(addMonths(month, count), MONTH_RANGE);
}
