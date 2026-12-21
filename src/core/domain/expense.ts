import type { ExpenseGroupKind } from "./chart-of-accounts.ts";
import type { IsoDate, YearMonth } from "./dates.ts";
import { monthOf } from "./dates.ts";
import type { Cents } from "./money.ts";

/**
 * An expense (saída): money the clinic owes or paid. It counts in the
 * Resumo in the month of its due date (competence) and in the cash flow in
 * the month it was paid.
 */
export interface ExpenseDates {
	dueDate: IsoDate;
	/** Null: not paid yet. */
	paidDate: IsoDate | null;
}

export type ExpenseStatus = "paid" | "due" | "overdue";

/**
 * Paid when it has a paid date; overdue when unpaid and due before `today`;
 * otherwise due.
 *
 * Example: `expenseStatus({ dueDate: "2027-03-10", paidDate: null }, "2027-03-15")` → `"overdue"`.
 */
export function expenseStatus(expense: ExpenseDates, today: IsoDate): ExpenseStatus {
	if (expense.paidDate !== null) return "paid";
	return expense.dueDate < today ? "overdue" : "due";
}

export interface ResultExpense extends ExpenseDates {
	amountCents: Cents;
	categoryId: string;
}

/**
 * The expenses of `month` that come out of the Resumo's net profit: due in
 * that month, paid or not, of a category whose group counts in the result.
 * A category the map does not know counts (never drop money silently).
 *
 * Example: `resultExpensesIn(expenses, "2027-03", kindOf)` → `120_000`.
 */
export function resultExpensesIn(
	expenses: Iterable<ResultExpense>,
	month: YearMonth,
	kindOf: (categoryId: string) => ExpenseGroupKind | undefined,
): Cents {
	let total = 0;
	for (const expense of expenses) {
		if (monthOf(expense.dueDate) !== month) continue;
		if (kindOf(expense.categoryId) === "cash_only") continue;
		total += expense.amountCents;
	}
	return total;
}
