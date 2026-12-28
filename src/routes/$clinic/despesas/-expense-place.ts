import type { Elsewhere } from "../../../components/saved-elsewhere.ts";
import { cashFlowMonth } from "../../../core/domain/cash-flow.ts";
import { type IsoDate, monthOf, type YearMonth } from "../../../core/domain/dates.ts";
import type { ExpenseDates } from "../../../core/domain/expense.ts";
import { dueDateIn, seriesHorizon } from "../../../core/domain/expense-series.ts";
import { dayOf, type NewExpenseFields } from "./-expense-fields.ts";

/** What the expenses screen lists: a month, by due date or as the cash flow counts it. */
export interface ExpensesShown {
	month: YearMonth;
	basis: "due" | "cash";
	today: IsoDate;
}

/** Where to find an expense that the screen does not show. */
export interface ExpensePlace extends Pick<Elsewhere, "month" | "joint"> {
	basis: "due" | "cash";
}

const DUE = ", com vencimento em";
const PAID = ", com pagamento em";

function placeOf(expense: ExpenseDates, shown: ExpensesShown): ExpensePlace | null {
	const dueMonth = monthOf(expense.dueDate);
	if (shown.basis === "due") {
		if (dueMonth === shown.month) return null;
		return { month: dueMonth, joint: DUE, basis: "due" };
	}
	const month = cashFlowMonth(
		{ ...expense, categoryId: "", amountCents: 0 },
		monthOf(shown.today),
	);
	if (month === shown.month) return null;
	// Unpaid and not ahead: the cash flow does not list it in any month.
	if (month === null) return { month: dueMonth, joint: DUE, basis: "due" };
	return { month, joint: expense.paidDate ? PAID : DUE, basis: "cash" };
}

/**
 * Where a saved expense went, or null when the screen shows it. Of a recurring
 * one, `dates` has every expense that may be on the screen, the first one first.
 *
 * Example: `expensePlace([{ dueDate: "2027-04-10", paidDate: null }], { month: "2027-03",
 * basis: "due", today })` → `{ month: "2027-04", joint: ", com vencimento em", basis: "due" }`.
 */
export function expensePlace(
	dates: readonly ExpenseDates[],
	shown: ExpensesShown,
): ExpensePlace | null {
	const places = dates.map((each) => placeOf(each, shown));
	return places.some((place) => place === null) ? null : (places[0] ?? null);
}

/** The expenses a new one creates, as far as the month on the screen needs them. */
export function newExpenseDates(
	{ dueDate, paidDate, repeats, endMonth }: NewExpenseFields,
	{ month, today }: ExpensesShown,
): ExpenseDates[] {
	const first = { dueDate, paidDate };
	const last = endMonth || seriesHorizon(monthOf(today));
	if (!repeats || month <= monthOf(dueDate) || month > last) return [first];
	return [first, { dueDate: dueDateIn(month, dayOf(dueDate)), paidDate: null }];
}
