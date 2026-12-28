import { monthFromSearch } from "../../../components/month-search.ts";
import { newFromSearch } from "../../../components/use-form-shortcut.ts";
import type { YearMonth } from "../../../core/domain/dates.ts";
import type { ExpenseStatus } from "../../../core/domain/expense.ts";

export interface ExpensesSearch {
	month?: YearMonth;
	/** Only this category (a link from the Resumo or the cash flow). */
	category?: string;
	status?: ExpenseStatus;
	/** Opens the "nova despesa" dialog. */
	new?: boolean;
	/** "cash": the month as the cash flow counts it (its links), not by due date. */
	basis?: "cash";
}

export const EXPENSE_STATUS_LABELS: Record<ExpenseStatus, string> = {
	due: "A pagar",
	overdue: "Vencida",
	paid: "Paga",
};

const STATUSES = Object.keys(EXPENSE_STATUS_LABELS) as ExpenseStatus[];

/**
 * The filters of the expenses screen from its URL; anything malformed is
 * dropped (the category is checked against the chart on the screen).
 *
 * Example: `expensesSearch({ month: "2027-03", status: "paid" })` →
 * `{ month: "2027-03", status: "paid" }`.
 */
export function expensesSearch(search: Record<string, unknown>): ExpensesSearch {
	const category =
		typeof search.category === "string" && /^[\w-]{1,64}$/.test(search.category)
			? search.category
			: undefined;
	const status = STATUSES.find((each) => each === search.status);
	return {
		month: monthFromSearch(search),
		category,
		status,
		new: newFromSearch(search),
		basis: search.basis === "cash" ? "cash" : undefined,
	};
}
