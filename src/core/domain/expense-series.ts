import { addMonths, type IsoDate, lastDayOf, type YearMonth, yearOf } from "./dates.ts";

/** Day of the month a recurring expense falls due: 1 to 31. */
export const MIN_DUE_DAY = 1;
export const MAX_DUE_DAY = 31;

/**
 * The due date of a recurring expense in `month`. A day past the end of the
 * month falls on its last day.
 *
 * Example: `dueDateIn("2027-02", 31)` → `"2027-02-28"`.
 */
export function dueDateIn(month: YearMonth, dueDay: number): IsoDate {
	const last = lastDayOf(month);
	const lastDay = Number(last.slice(8));
	const day = Math.min(Math.max(dueDay, MIN_DUE_DAY), lastDay);
	return `${month}-${String(day).padStart(2, "0")}`;
}

/**
 * How far a recurring expense without an end is generated ahead: December of
 * the year after `currentMonth`.
 *
 * Example: `seriesHorizon("2027-03")` → `"2028-12"`.
 */
export function seriesHorizon(currentMonth: YearMonth): YearMonth {
	return `${yearOf(currentMonth) + 1}-12`;
}

export interface SeriesPeriod {
	startMonth: YearMonth;
	/** Last month (inclusive); null: no end. */
	endMonth: YearMonth | null;
}

/**
 * The months of a series after `after` (exclusive; null: from the start) up
 * to `until`, both bounded by the series' own period.
 *
 * Example: `seriesMonthsBetween({ startMonth: "2027-01", endMonth: "2027-04" },
 * "2027-02", "2027-12")` → `["2027-03", "2027-04"]`.
 */
export function seriesMonthsBetween(
	period: SeriesPeriod,
	after: YearMonth | null,
	until: YearMonth,
): YearMonth[] {
	const first =
		after !== null && after >= period.startMonth
			? addMonths(after, 1)
			: period.startMonth;
	const last =
		period.endMonth !== null && period.endMonth < until ? period.endMonth : until;
	const months: YearMonth[] = [];
	for (let month = first; month <= last; month = addMonths(month, 1))
		months.push(month);
	return months;
}
