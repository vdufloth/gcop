import { isIsoDate, monthOf, type YearMonth } from "../../../core/domain/dates.ts";
import { type Cents, readMoney } from "../../../core/domain/money.ts";

/** What the expense form holds, read and checked before it is sent. */
export interface ExpenseFields {
	description: string;
	categoryId: string;
	amountCents: Cents;
	dueDate: string;
	notes: string;
}

export interface NewExpenseFields extends ExpenseFields {
	/** "Repete todo mês". */
	repeats: boolean;
	/** Last month of a recurring expense; "" when it has no end. */
	endMonth: YearMonth | "";
	/** "Já está paga": the day it was paid; null when not paid. */
	paidDate: string | null;
}

/** "Só este mês" or "este e os seguintes", for a recurring expense being edited. */
export type EditScope = "this" | "following";

/**
 * The fields as typed, or the message of what is wrong with them (shown in the
 * dialog, in Portuguese).
 *
 * Example: `readExpenseFields(form)` → `{ fields: { description: "Aluguel", ... } }`.
 */
export function readExpenseFields(
	form: FormData,
): { fields: NewExpenseFields } | { error: string } {
	const text = (name: string) => String(form.get(name) ?? "").trim();
	const amountCents = readMoney(text("amount"));
	if (text("description") === "") return { error: "Informe a descrição." };
	if (text("categoryId") === "") return { error: "Escolha a categoria." };
	if (amountCents === null) return { error: "Informe o valor." };
	if (!isIsoDate(text("dueDate"))) return { error: "Informe o vencimento." };
	const paid = form.get("paid") === "on";
	if (paid && !isIsoDate(text("paidDate")))
		return { error: "Informe a data do pagamento." };
	const endMonth = text("endMonth") as YearMonth | "";
	const repeats = form.get("repeats") === "on";
	if (repeats && endMonth !== "" && endMonth < monthOf(text("dueDate"))) {
		return { error: "O último mês não pode ser anterior ao do vencimento." };
	}
	return {
		fields: {
			description: text("description"),
			categoryId: text("categoryId"),
			amountCents,
			dueDate: text("dueDate"),
			notes: text("notes"),
			repeats,
			endMonth,
			paidDate: paid ? text("paidDate") : null,
		},
	};
}

/** The day of the month of an ISO date: the due day of a recurring expense. */
export function dayOf(date: string): number {
	return Number(date.slice(8, 10));
}

/**
 * The due day "este e os seguintes" saves: the series' own day when the date
 * was left as it was (a day-31 series shows 30/04 in April, and must stay on
 * the 31st), else the day typed.
 *
 * Example: `seriesDueDay({ dueDate: "2027-04-30", series: { dueDay: 31 } }, "2027-04-30")` → `31`.
 */
export function seriesDueDay(
	expense: { dueDate: string; series: { dueDay: number } | null },
	dueDate: string,
): number {
	if (expense.series && dueDate === expense.dueDate) return expense.series.dueDay;
	return dayOf(dueDate);
}
