import { INVALID_AMOUNT } from "../../../components/money-input.tsx";
import { isIsoDate, monthOf, type YearMonth } from "../../../core/domain/dates.ts";
import { type Cents, readMoney } from "../../../core/domain/money.ts";
import type { FieldErrors } from "../../../lib/field-problems.ts";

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

/** Where each thing the server may refuse is typed, by its path in the input. */
export const EXPENSE_FIELD_IDS = {
	description: "expense-description",
	categoryId: "expense-category",
	amountCents: "expense-amount",
	dueDate: "expense-due",
	endMonth: "expense-end",
	paidDate: "expense-paid",
	firstPaidDate: "expense-paid",
	notes: "expense-notes",
};

/** A new expense is never of zero; one recorded so before can still be edited. */
function amountProblem(amountCents: Cents | null, typed: string, isNew: boolean) {
	if (typed === "") return "Informe o valor.";
	if (amountCents === null) return INVALID_AMOUNT;
	return isNew && amountCents === 0 && "O valor da despesa deve ser maior que zero.";
}

/** What is wrong with the fields, all of it, by the control's id. */
function problemsOf(
	fields: Omit<NewExpenseFields, "amountCents"> & { amountCents: Cents | null },
	typedAmount: string,
	isNew: boolean,
): FieldErrors {
	const { dueDate, endMonth, paidDate } = fields;
	const isDueRight = isIsoDate(dueDate);
	const endsBefore =
		fields.repeats && isDueRight && endMonth !== "" && endMonth < monthOf(dueDate);
	const problems = {
		"expense-description": fields.description === "" && "Informe a descrição.",
		"expense-category": fields.categoryId === "" && "Escolha a categoria.",
		"expense-amount": amountProblem(fields.amountCents, typedAmount, isNew),
		"expense-due": !isDueRight && "Informe o vencimento.",
		"expense-end": endsBefore && "O último mês não pode ser anterior ao do vencimento.",
		"expense-paid":
			paidDate !== null && !isIsoDate(paidDate) && "Informe a data do pagamento.",
	};
	return Object.fromEntries(
		Object.entries(problems).filter((entry): entry is [string, string] =>
			Boolean(entry[1]),
		),
	);
}

/**
 * The fields as typed, or the message of each one that is wrong (shown under
 * it, in Portuguese). `isNew`: being created, not edited.
 *
 * Example: `readExpenseFields(form, { isNew: true })` → `{ fields: { description: "Aluguel", ... } }`.
 */
export function readExpenseFields(
	form: FormData,
	{ isNew }: { isNew: boolean },
): { fields: NewExpenseFields } | { problems: FieldErrors } {
	const text = (name: string) => String(form.get(name) ?? "").trim();
	const amountCents = readMoney(text("amount"));
	const fields = {
		description: text("description"),
		categoryId: text("categoryId"),
		dueDate: text("dueDate"),
		notes: text("notes"),
		repeats: form.get("repeats") === "on",
		endMonth: text("endMonth") as YearMonth | "",
		paidDate: form.get("paid") === "on" ? text("paidDate") : null,
	};
	const problems = problemsOf({ ...fields, amountCents }, text("amount"), isNew);
	if (amountCents === null || Object.keys(problems).length > 0) return { problems };
	return { fields: { ...fields, amountCents } };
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
