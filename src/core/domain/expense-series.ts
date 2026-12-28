import { addMonths, type IsoDate, lastDayOf, type YearMonth, yearOf } from "./dates.ts";
import { type ExpenseDates, expenseStatus } from "./expense.ts";
import type { Cents } from "./money.ts";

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

/** What a recurring expense gives to each of its months. */
interface SeriesContent {
	description: string;
	categoryId: string;
	amountCents: Cents;
	notes: string | null;
}

interface StoredSeriesExpense extends SeriesContent, ExpenseDates {
	id: string;
	seriesMonth: YearMonth | null;
}

/** An expense of a recurring one that is still to be paid. */
export interface OpenSeriesExpense {
	id: string;
	month: YearMonth;
	overdue: boolean;
	/** Not what the recurring expense says now: edited alone, or left out of a change. */
	different: boolean;
}

function differs(
	expense: StoredSeriesExpense,
	month: YearMonth,
	series: SeriesContent & { dueDay: number },
): boolean {
	return (
		expense.description !== series.description ||
		expense.categoryId !== series.categoryId ||
		expense.amountCents !== series.amountCents ||
		expense.notes !== series.notes ||
		expense.dueDate !== dueDateIn(month, series.dueDay)
	);
}

/**
 * The unpaid expenses of a recurring one, with what its owner should know before
 * they are deleted. `different` does not say why: a month edited alone and one
 * left out of "este e os seguintes" look the same.
 */
export function openExpensesOf(
	series: SeriesContent & { dueDay: number },
	expenses: readonly StoredSeriesExpense[],
	today: IsoDate,
): OpenSeriesExpense[] {
	return expenses.flatMap((expense) => {
		const month = expense.seriesMonth;
		if (month === null || expense.paidDate !== null) return [];
		const overdue = expenseStatus(expense, today) === "overdue";
		const different = differs(expense, month, series);
		return [{ id: expense.id, month, overdue, different }];
	});
}

/** The numbers a person is shown before ending a recurring expense. */
export interface EndingCounts {
	count: number;
	overdue: number;
	different: number;
}

export interface SeriesEnding extends EndingCounts {
	/** The expenses to delete. */
	ids: string[];
}

/**
 * What ending a recurring expense from `fromMonth` on deletes. The one rule for
 * both the numbers shown before and the deletion itself.
 *
 * Example: `seriesEnding(openExpensesOf(series, expenses, today), "2027-07")` →
 * `{ ids: [...], count: 18, overdue: 0, different: 1 }`.
 */
export function seriesEnding(
	open: readonly OpenSeriesExpense[],
	fromMonth: YearMonth,
): SeriesEnding {
	const going = open.filter((expense) => expense.month >= fromMonth);
	return {
		ids: going.map((expense) => expense.id),
		count: going.length,
		overdue: going.filter((expense) => expense.overdue).length,
		different: going.filter((expense) => expense.different).length,
	};
}
