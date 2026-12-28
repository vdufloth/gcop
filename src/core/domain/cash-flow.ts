import { type IsoDate, monthOf, type YearMonth } from "./dates.ts";
import type { Cents } from "./money.ts";

/*
 * The cash flow (DFC): money in and out of each month. Up to the clinic's
 * current month it is what happened (an expense counts on the day it was
 * paid); after it, a forecast (an unpaid expense counts in its due month).
 */

export interface CashExpense {
	categoryId: string;
	amountCents: Cents;
	dueDate: IsoDate;
	paidDate: IsoDate | null;
}

/** Where an expense falls in the cash flow of `months`, or null when outside. */
export function cashFlowMonth(
	expense: CashExpense,
	currentMonth: YearMonth,
): YearMonth | null {
	if (expense.paidDate !== null) return monthOf(expense.paidDate);
	const due = monthOf(expense.dueDate);
	return due > currentMonth ? due : null;
}

export interface ExpenseCells {
	/** Per category, one amount per month of `months`. */
	byCategory: Map<string, Cents[]>;
	/**
	 * Per month up to the current one: unpaid expenses due in it ("ainda a
	 * pagar"). They are not in `byCategory`: no money left yet.
	 */
	unpaid: Cents[];
}

/**
 * The expenses of a year as cash-flow cells: paid ones in the month they were
 * paid; unpaid ones in their due month when it is after `currentMonth`, and
 * otherwise only in `unpaid`.
 *
 * Example: rent due "2027-03-10" paid "2027-04-02", seen in April → April's cell.
 */
export function expenseCells(
	expenses: Iterable<CashExpense>,
	months: readonly YearMonth[],
	currentMonth: YearMonth,
): ExpenseCells {
	const index = new Map(months.map((month, at) => [month, at]));
	const byCategory = new Map<string, Cents[]>();
	const unpaid = months.map(() => 0);
	for (const expense of expenses) {
		const month = cashFlowMonth(expense, currentMonth);
		if (month === null) {
			const due = index.get(monthOf(expense.dueDate));
			if (due !== undefined) unpaid[due] = (unpaid[due] ?? 0) + expense.amountCents;
			continue;
		}
		const at = index.get(month);
		if (at === undefined) continue;
		const cells = byCategory.get(expense.categoryId) ?? months.map(() => 0);
		cells[at] = (cells[at] ?? 0) + expense.amountCents;
		byCategory.set(expense.categoryId, cells);
	}
	return { byCategory, unpaid };
}

/** Money still to come in, by the date the app has for it. */
export interface CashCharge {
	/** The appointment's date, or the one other revenue is expected on. */
	date: IsoDate;
	amountCents: Cents;
}

/**
 * The open charges of a year as cells of reference ("A receber"): each in the
 * month of its date when that is ahead, and otherwise, overdue or not, in the
 * current month, since money not received yet cannot come in the past. They
 * are not money in: nothing of the balance reads them.
 *
 * Example: a balance of an appointment of "2027-01-20", seen in March → March's cell.
 */
export function receivableCells(
	charges: Iterable<CashCharge>,
	months: readonly YearMonth[],
	currentMonth: YearMonth,
): Cents[] {
	const cells = months.map(() => 0);
	for (const { date, amountCents } of charges) {
		const dated = monthOf(date);
		const at = months.indexOf(dated > currentMonth ? dated : currentMonth);
		if (at >= 0) cells[at] = (cells[at] ?? 0) + amountCents;
	}
	return cells;
}

/** Adds rows of cells column by column. */
export function addCells(rows: readonly (readonly Cents[])[], length: number): Cents[] {
	return Array.from({ length }, (_, at) =>
		rows.reduce((sum, row) => sum + (row[at] ?? 0), 0),
	);
}

/** The running total of `cells`, from the first. */
export function runningTotal(cells: readonly Cents[]): Cents[] {
	let total = 0;
	return cells.map((cell) => {
		total += cell;
		return total;
	});
}
