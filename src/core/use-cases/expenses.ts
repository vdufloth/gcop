import { z } from "zod";
import { cashFlowMonth } from "../domain/cash-flow.ts";
import type { ExpenseGroupKind } from "../domain/chart-of-accounts.ts";
import {
	EARLIEST_RECORD_DATE,
	firstDayOf,
	formatDate,
	type IsoDate,
	lastDayOf,
	monthOf,
	type YearMonth,
} from "../domain/dates.ts";
import { type ExpenseStatus, expenseStatus } from "../domain/expense.ts";
import { newId } from "../domain/id.ts";
import { type Cents, sumCents } from "../domain/money.ts";
import { TEXT_LIMITS } from "../domain/text.ts";
import type {
	Expense,
	ExpenseCategory,
	ExpenseGroup,
	ExpenseSeries,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { type ChartGroup, chartOf } from "./expense-categories.ts";
import {
	assertRecordDate,
	assertSameVersion,
	assertSaved,
	clientId,
	currentMonth,
	isoDate,
	linkable,
	moneyCents,
	notesText,
	optionalMonth,
	recordId,
	recordVersion,
	requiredId,
} from "./shared.ts";

type WriteRepos = Pick<Repositories, "transaction">;
type Tx = Pick<Repositories, "expenses" | "chartOfAccounts">;

const NOT_FOUND = "Despesa não encontrada.";

export const expenseDescription = z
	.string({ error: "Informe a descrição." })
	.trim()
	.min(1, "Informe a descrição.")
	.max(
		TEXT_LIMITS.name,
		`A descrição deve ter no máximo ${TEXT_LIMITS.name} caracteres.`,
	);

export const expenseCategoryId = requiredId("Escolha a categoria.");

export const expenseAmount = moneyCents("Informe o valor.").nonnegative(
	"O valor não pode ser negativo.",
);

/**
 * The amount of an expense being created: never zero. One already recorded with
 * zero can still be edited and paid, hence `expenseAmount`.
 */
export const newExpenseAmount = moneyCents("Informe o valor.").positive(
	"O valor da despesa deve ser maior que zero.",
);

/** A paid date: optional on create ("" and null: not paid). */
const optionalPaidDate = z
	.union([isoDate, z.literal("")])
	.nullish()
	.transform((value) => value || null);

const expenseFields = z.object({
	description: expenseDescription,
	categoryId: expenseCategoryId,
	amountCents: expenseAmount,
	dueDate: isoDate,
	notes: notesText,
});

export const listExpensesInput = z
	.object({
		month: optionalMonth,
		/**
		 * "due" (default): the expenses due in the month, as the Resumo counts
		 * them. "cash": the ones the cash flow puts in the month (paid in it, or,
		 * in a month ahead, unpaid and due in it), where its links lead.
		 */
		basis: z.enum(["due", "cash"]).default("due"),
	})
	.default({ basis: "due" });
export const createExpenseInput = expenseFields.extend({
	id: clientId,
	amountCents: newExpenseAmount,
	paidDate: optionalPaidDate,
});
export const updateExpenseInput = expenseFields.extend({
	id: recordId,
	version: recordVersion,
});
export const payExpenseInput = z.object({
	id: recordId,
	version: recordVersion,
	paidDate: isoDate,
	/** What was actually paid (fees, discount); the expense takes this amount. */
	amountCents: expenseAmount,
});
export const unpayExpenseInput = z.object({ id: recordId, version: recordVersion });
export const deleteExpenseInput = z.object({ id: recordId });

export type ListExpensesInput = z.input<typeof listExpensesInput>;
export type CreateExpenseInput = z.input<typeof createExpenseInput>;
export type UpdateExpenseInput = z.input<typeof updateExpenseInput>;
export type PayExpenseInput = z.input<typeof payExpenseInput>;
export type UnpayExpenseInput = z.input<typeof unpayExpenseInput>;
export type DeleteExpenseInput = z.input<typeof deleteExpenseInput>;

/** The recurring expense an expense belongs to, as the edit dialog needs it. */
export interface SeriesSummary {
	id: string;
	version: number;
	dueDay: number;
	startMonth: YearMonth;
	endMonth: YearMonth | null;
}

export interface ExpenseView extends Expense {
	status: ExpenseStatus;
	categoryName: string;
	groupName: string;
	groupKind: ExpenseGroupKind;
	series: SeriesSummary | null;
}

export interface ExpenseTotals {
	count: number;
	totalCents: Cents;
	paidCents: Cents;
	/** Due and not paid yet, overdue included. */
	openCents: Cents;
	/** Of the total, what is of "só no caixa" groups: not in the Resumo's profit. */
	cashOnlyCents: Cents;
}

export interface ExpenseMonth {
	month: YearMonth;
	basis: "due" | "cash";
	today: IsoDate;
	/** Due in the month, by due date. */
	expenses: ExpenseView[];
	totals: ExpenseTotals;
	/** Overdue expenses of other months: how many and the oldest month. */
	overdueElsewhere: { count: number; totalCents: Cents; oldestMonth: YearMonth | null };
	/** The chart of accounts, for the form's picker and the filter. */
	chart: ChartGroup[];
}

/** Totals of a list of expenses (the month, or a filtered part of it). */
export function expenseTotals(expenses: readonly ExpenseView[]): ExpenseTotals {
	const paid = expenses.filter((expense) => expense.status === "paid");
	const open = expenses.filter((expense) => expense.status !== "paid");
	const cashOnly = expenses.filter((expense) => expense.groupKind === "cash_only");
	return {
		count: expenses.length,
		totalCents: sumCents(expenses.map((expense) => expense.amountCents)),
		paidCents: sumCents(paid.map((expense) => expense.amountCents)),
		openCents: sumCents(open.map((expense) => expense.amountCents)),
		cashOnlyCents: sumCents(cashOnly.map((expense) => expense.amountCents)),
	};
}

function seriesSummary(series: ExpenseSeries): SeriesSummary {
	const { id, version, dueDay, startMonth, endMonth } = series;
	return { id, version, dueDay, startMonth, endMonth };
}

/** Builds the views of expenses with their category, group and series. */
export function expenseViews(
	expenses: readonly Expense[],
	chart: { groups: ExpenseGroup[]; categories: ExpenseCategory[] },
	series: readonly ExpenseSeries[],
	today: IsoDate,
): ExpenseView[] {
	const groups = new Map(chart.groups.map((group) => [group.id, group]));
	const categories = new Map(
		chart.categories.map((category) => [category.id, category]),
	);
	const seriesById = new Map(series.map((each) => [each.id, each]));
	return expenses.map((expense) => {
		const category = categories.get(expense.categoryId);
		const group = category ? groups.get(category.groupId) : undefined;
		const recurring = expense.seriesId ? seriesById.get(expense.seriesId) : undefined;
		return {
			...expense,
			status: expenseStatus(expense, today),
			categoryName: category?.name ?? "—",
			groupName: group?.name ?? "—",
			groupKind: group?.kind ?? "result",
			series: recurring ? seriesSummary(recurring) : null,
		};
	});
}

/**
 * The expenses due in a month (default: the clinic's current one), with their
 * status, totals and how many are overdue in other months.
 *
 * Example: `listExpenses(repos, context, { month: "2027-03" })`.
 */
/** The expenses the cash flow puts in `month` (`cashFlowMonth`), by due date. */
async function cashExpensesOf(
	repos: Pick<Repositories, "expenses">,
	context: ClinicContext,
	month: YearMonth,
): Promise<Expense[]> {
	const clinicId = context.clinic.id;
	const range = { from: firstDayOf(month), to: lastDayOf(month) };
	const [paid, due] = await Promise.all([
		repos.expenses.listByPaidDate(clinicId, range),
		repos.expenses.listByDueDate(clinicId, range),
	]);
	const byId = new Map([...paid, ...due].map((expense) => [expense.id, expense]));
	const today = currentMonth(context);
	return [...byId.values()]
		.filter((expense) => cashFlowMonth(expense, today) === month)
		.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export async function listExpenses(
	repos: Pick<Repositories, "expenses" | "expenseSeries" | "chartOfAccounts">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<ExpenseMonth> {
	const input = listExpensesInput.parse(rawInput);
	const month = input.month ?? currentMonth(context);
	const clinicId = context.clinic.id;
	const range = { from: firstDayOf(month), to: lastDayOf(month) };
	const [found, overdue, groups, categories, series] = await Promise.all([
		input.basis === "due"
			? repos.expenses.listByDueDate(clinicId, range)
			: cashExpensesOf(repos, context, month),
		repos.expenses.listUnpaidDueBefore(clinicId, context.today),
		repos.chartOfAccounts.listGroups(clinicId),
		repos.chartOfAccounts.listCategories(clinicId),
		repos.expenseSeries.list(clinicId),
	]);
	const expenses = expenseViews(found, { groups, categories }, series, context.today);
	const elsewhere = overdue.filter((expense) => monthOf(expense.dueDate) !== month);
	return {
		month,
		basis: input.basis,
		today: context.today,
		expenses,
		totals: expenseTotals(expenses),
		overdueElsewhere: {
			count: elsewhere.length,
			totalCents: sumCents(elsewhere.map((expense) => expense.amountCents)),
			oldestMonth: elsewhere[0] ? monthOf(elsewhere[0].dueDate) : null,
		},
		chart: chartOf(groups, categories),
	};
}

/**
 * A paid date is a day that already happened (in the clinic's time zone),
 * from 2000 on: paying ahead is not recorded.
 */
export function assertPaidDate(date: IsoDate, context: ClinicContext): void {
	if (date >= EARLIEST_RECORD_DATE && date <= context.today) return;
	throw new DomainError(
		"invalid",
		`A data do pagamento deve ficar entre ${formatDate(EARLIEST_RECORD_DATE)} e hoje (${formatDate(context.today)}).`,
		"paidDate",
	);
}

/** The category must exist; an inactive one only stays on what already had it. */
export async function assertCategory(
	repos: Pick<Repositories, "chartOfAccounts">,
	clinicId: string,
	categoryId: string,
	alreadyLinked: boolean,
): Promise<void> {
	linkable(
		await repos.chartOfAccounts.findCategory(clinicId, categoryId),
		alreadyLinked,
		{
			missing: "Categoria não encontrada.",
			inactive: "Esta categoria está inativa. Escolha outra.",
		},
	);
}

async function findExpense(tx: Tx, clinicId: string, id: string): Promise<Expense> {
	const expense = await tx.expenses.findById(clinicId, id);
	if (!expense) throw new DomainError("not_found", NOT_FOUND);
	return expense;
}

/**
 * Records a one-off expense, paid already when `paidDate` is given.
 * Idempotent on `id`, like appointments: a repeat writes nothing.
 *
 * Example: `createExpense(repos, context, { description: "Conserto do
 * compressor", categoryId, amountCents: 45_000, dueDate: "2027-03-20" })` → `{ id }`.
 */
export async function createExpense(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const { id: sentId, ...input } = createExpenseInput.parse(rawInput);
	assertRecordDate(input.dueDate, context, "dueDate");
	if (input.paidDate !== null) assertPaidDate(input.paidDate, context);
	const clinicId = context.clinic.id;
	const id = sentId ?? newId();
	await repos.transaction(async (tx) => {
		if (sentId && (await tx.expenses.findById(clinicId, sentId))) return;
		await assertCategory(tx, clinicId, input.categoryId, false);
		await tx.expenses.insert(clinicId, {
			id,
			...input,
			seriesId: null,
			seriesMonth: null,
		});
	});
	return { id };
}

/**
 * Edits one expense ("só este mês" when it is recurring): the rest of its
 * series does not change. `version` must be the one the caller loaded.
 */
export async function updateExpense(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, ...changes } = updateExpenseInput.parse(rawInput);
	assertRecordDate(changes.dueDate, context, "dueDate");
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const expense = await findExpense(tx, clinicId, id);
		assertSameVersion(expense.version, version);
		await assertCategory(
			tx,
			clinicId,
			changes.categoryId,
			changes.categoryId === expense.categoryId,
		);
		assertSaved(await tx.expenses.update(clinicId, id, changes, version));
	});
}

/**
 * Marks an expense paid on `paidDate` with the amount actually paid. Paying
 * again changes the date or the amount.
 *
 * Example: `payExpense(repos, context, { id, version: 1, paidDate: "2027-03-12",
 * amountCents: 46_000 })`.
 */
export async function payExpense(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, paidDate, amountCents } = payExpenseInput.parse(rawInput);
	assertPaidDate(paidDate, context);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const expense = await findExpense(tx, clinicId, id);
		assertSameVersion(expense.version, version);
		assertSaved(
			await tx.expenses.update(clinicId, id, { paidDate, amountCents }, version),
		);
	});
}

/** Undoes a payment: the expense is due (or overdue) again. */
export async function unpayExpense(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version } = unpayExpenseInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const expense = await findExpense(tx, clinicId, id);
		assertSameVersion(expense.version, version);
		assertSaved(await tx.expenses.update(clinicId, id, { paidDate: null }, version));
	});
}

/**
 * Deletes one expense. A recurring one leaves a gap in its series: that month
 * is not generated again.
 */
export async function deleteExpense(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = deleteExpenseInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		await findExpense(tx, clinicId, id);
		await tx.expenses.delete(clinicId, id);
	});
}
