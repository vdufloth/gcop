import { z } from "zod";
import { type ExpenseGroupKind, kindByCategory } from "../domain/chart-of-accounts.ts";
import {
	firstDayOf,
	lastDayOf,
	monthOf,
	monthsOfYear,
	type YearMonth,
} from "../domain/dates.ts";
import { resultExpensesIn } from "../domain/expense.ts";
import type { Cents } from "../domain/money.ts";
import {
	billedByProcedure,
	type ProcedureRevenue,
	receivedBySource,
	type SourceReceived,
} from "../domain/statement.ts";
import {
	isForecastMonth,
	type MonthlySummary,
	monthlySummaries,
	monthlySummary,
	realizedTotals,
	type SummaryTotals,
} from "../domain/summary.ts";
import { type MethodTotal, totalsByMethod } from "../domain/totals.ts";
import { sumTransfers, type TransferRow, transferRows } from "../domain/transfers.ts";
import type {
	Expense,
	ExpenseCategory,
	ExpenseGroup,
	NamedItem,
	Repositories,
} from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { type MissingRecurring, missingRecurring } from "./expense-series.ts";
import { type PeriodRecords, readPeriodRecords } from "./period-records.ts";
import { currentMonth, optionalMonth } from "./shared.ts";
import { currentYear, knownYear, optionalYear } from "./year.ts";

type Repos = Pick<
	Repositories,
	"appointments" | "receipts" | "invoices" | "expenses" | "chartOfAccounts"
>;
type StatementRepos = Repos & Pick<Repositories, "partners" | "expenseSeries">;
type MonthRepos = StatementRepos & Pick<Repositories, "procedures" | "paymentMethods">;

export const getMonthlySummaryInput = z.object({ month: optionalMonth }).default({});
export const getYearlySummaryInput = z.object({ year: knownYear });
export const getYearlyStatementInput = z.object({ year: optionalYear }).default({});

export type GetMonthlySummaryInput = z.input<typeof getMonthlySummaryInput>;
export type GetYearlySummaryInput = z.input<typeof getYearlySummaryInput>;
export type GetYearlyStatementInput = z.input<typeof getYearlyStatementInput>;

interface PeriodExpenses {
	/** Due in the period, paid or not. */
	expenses: Expense[];
	groups: ExpenseGroup[];
	categories: ExpenseCategory[];
	kindOf: (categoryId: string) => ExpenseGroupKind | undefined;
}

/** Everything a statement of `months` is computed from. */
async function readPeriod(
	repos: Repos,
	clinicId: string,
	months: readonly [YearMonth, ...YearMonth[]],
): Promise<PeriodRecords & PeriodExpenses> {
	const first = months[0];
	const last = months[months.length - 1] ?? first;
	const [records, expenses, groups, categories] = await Promise.all([
		readPeriodRecords(repos, clinicId, months),
		repos.expenses.listByDueDate(clinicId, {
			from: firstDayOf(first),
			to: lastDayOf(last),
		}),
		repos.chartOfAccounts.listGroups(clinicId),
		repos.chartOfAccounts.listCategories(clinicId),
	]);
	return {
		...records,
		expenses,
		groups,
		categories,
		kindOf: kindByCategory(groups, categories),
	};
}

/**
 * The statement of one month (default: the clinic's current month), reading
 * only that month's appointments, receipts and invoices. Commissions come from the terms
 * frozen on each receipt and tax from the rate frozen on each invoice, so editing an appointment never changes a past month.
 * Net profit already has the month's expenses taken out (`resultExpensesIn`:
 * due in the month, of a group that counts in the result).
 *
 * Example: `getMonthlySummary(repos, context, { month: "2027-03" })`.
 */
export async function getMonthlySummary(
	repos: Repos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<MonthlySummary> {
	const month = getMonthlySummaryInput.parse(rawInput).month ?? currentMonth(context);
	const { appointments, receipts, invoices, expenses, kindOf } = await readPeriod(
		repos,
		context.clinic.id,
		[month],
	);
	return monthlySummary({
		month,
		appointments,
		receipts,
		invoices,
		expensesCents: resultExpensesIn(expenses, month, kindOf),
	});
}

async function summariesOfYear(
	repos: Repos,
	clinicId: string,
	year: number,
): Promise<MonthlySummary[]> {
	const months = monthsOfYear(year) as [YearMonth, ...YearMonth[]];
	const { appointments, receipts, invoices, expenses, kindOf } = await readPeriod(
		repos,
		clinicId,
		months,
	);
	const byMonth = new Map<YearMonth, Expense[]>();
	for (const expense of expenses) {
		const month = monthOf(expense.dueDate);
		const list = byMonth.get(month) ?? [];
		list.push(expense);
		byMonth.set(month, list);
	}
	return monthlySummaries({
		months,
		appointments,
		receipts,
		invoices,
		expensesOf: (month) => resultExpensesIn(byMonth.get(month) ?? [], month, kindOf),
	});
}

/** The twelve monthly statements of a year. */
export async function getYearlySummary(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<MonthlySummary[]> {
	const { year } = getYearlySummaryInput.parse(rawInput);
	return summariesOfYear(repos, context.clinic.id, year);
}

/** A transfer column of the yearly table; `partnerId: null` is "sem parceiro". */
export interface StatementPartner {
	partnerId: string | null;
	name: string | null;
}

/** A month of the yearly table. */
export interface StatementMonth extends MonthlySummary {
	/** Still ahead of the clinic's current month: a forecast, left out of `totals`. */
	forecast: boolean;
}

export interface YearlyStatement {
	year: number;
	currentMonth: YearMonth;
	/** January first. */
	months: StatementMonth[];
	/**
	 * Column by column, the sum of the months up to the clinic's current one
	 * (`realizedTotals`): all twelve for a past year, none (`null`) for a year
	 * that has not started.
	 */
	totals: SummaryTotals | null;
	/** The last month added into `totals`; null when there is none. */
	totalsThrough: YearMonth | null;
	/** Who gets a transfer column (`transferRows` over the whole year), by name. */
	partners: StatementPartner[];
	/** What this year lacks of the recurring expenses; null when nothing. */
	missingRecurring: MissingRecurring | null;
}

function lastRealized(months: StatementMonth[]): YearMonth | null {
	const realized = months.filter((month) => !month.forecast);
	return realized[realized.length - 1]?.month ?? null;
}

/**
 * The yearly statement (default: the clinic's current year): the twelve
 * months, the totals of what has already happened and who gets a transfer
 * column. Months after the clinic's current one are forecasts (their
 * expenses already count) and stay out of the totals. A year is read in a fixed
 * number of queries, whatever it holds.
 *
 * Example: `getYearlyStatement(repos, context, { year: 2027 })`.
 */
export async function getYearlyStatement(
	repos: StatementRepos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<YearlyStatement> {
	const year = getYearlyStatementInput.parse(rawInput).year ?? currentYear(context);
	const clinicId = context.clinic.id;
	const today = currentMonth(context);
	const [summaries, partners, series] = await Promise.all([
		summariesOfYear(repos, clinicId, year),
		repos.partners.list(clinicId),
		repos.expenseSeries.list(clinicId),
	]);
	const months = summaries.map(
		(month): StatementMonth => ({
			...month,
			forecast: isForecastMonth(month.month, today),
		}),
	);
	const moved = sumTransfers(summaries.map((month) => month.partners));
	return {
		year,
		currentMonth: today,
		months,
		totals: realizedTotals(summaries, today),
		totalsThrough: lastRealized(months),
		partners: transferRows(partners, moved).map((row) => ({
			partnerId: row.partnerId,
			name: row.partner?.name ?? null,
		})),
		missingRecurring: missingRecurring(
			series,
			{ from: `${year}-01`, to: `${year}-12` },
			context.today,
		),
	};
}

/** The expenses of one category in the month (what makes up `summary.expensesCents`). */
export interface MonthExpenseCategory {
	categoryId: string;
	categoryName: string;
	groupName: string;
	amountCents: Cents;
	count: number;
}

/** A procedure's billed total, with its name. */
export interface NamedProcedureRevenue extends ProcedureRevenue {
	procedureName: string | null;
}

/** The month's statement with what each figure is made of. */
export interface MonthStatement {
	month: YearMonth;
	/** After the clinic's current month: the figures are a forecast. */
	forecast: boolean;
	summary: MonthlySummary;
	/**
	 * Who is owed what, by name (`transferRows`): partners with movement or
	 * active, then the line without partner. Adds up to `summary.transferTotalCents`.
	 */
	transfers: TransferRow[];
	/** How many invoices `summary.invoicedCents` adds up. */
	invoiceCount: number;
	/** Received from appointments and from other revenue. */
	bySource: SourceReceived[];
	/** The value of the appointments per procedure, largest first. */
	byProcedure: NamedProcedureRevenue[];
	/** Received per payment method, largest first. */
	byMethod: MethodTotal[];
	/** The categories that make up `summary.expensesCents`, largest first. */
	expenses: MonthExpenseCategory[];
	/** What the month lacks of the recurring expenses; null when nothing. */
	missingRecurring: MissingRecurring | null;
}

function nameById(items: NamedItem[]): (id: string | null) => string | null {
	const names = new Map(items.map((item) => [item.id, item.name]));
	return (id) => (id === null ? null : (names.get(id) ?? null));
}

/**
 * The month's expenses that count in the result, added up by category,
 * largest first.
 */
export function expensesByCategory(
	period: PeriodExpenses,
	month: YearMonth,
): MonthExpenseCategory[] {
	const groups = new Map(period.groups.map((group) => [group.id, group.name]));
	const categories = new Map(
		period.categories.map((category) => [category.id, category]),
	);
	const rows = new Map<string, MonthExpenseCategory>();
	for (const expense of period.expenses) {
		if (monthOf(expense.dueDate) !== month) continue;
		if (period.kindOf(expense.categoryId) === "cash_only") continue;
		const category = categories.get(expense.categoryId);
		const row = rows.get(expense.categoryId) ?? {
			categoryId: expense.categoryId,
			categoryName: category?.name ?? "—",
			groupName: (category && groups.get(category.groupId)) ?? "—",
			amountCents: 0,
			count: 0,
		};
		row.amountCents += expense.amountCents;
		row.count += 1;
		rows.set(expense.categoryId, row);
	}
	return [...rows.values()].sort((a, b) => b.amountCents - a.amountCents);
}

/**
 * One month in detail (default: the clinic's current month): the same figures
 * as the yearly table plus what was received by source, appointments by procedure, receipts by payment
 * method, transfers by partner and the expenses by category.
 *
 * Example: `getMonthStatement(repos, context, { month: "2027-03" })`.
 */
export async function getMonthStatement(
	repos: MonthRepos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<MonthStatement> {
	const today = currentMonth(context);
	const month = getMonthlySummaryInput.parse(rawInput).month ?? today;
	const clinicId = context.clinic.id;
	const [period, partners, procedures, methods, series] = await Promise.all([
		readPeriod(repos, clinicId, [month]),
		repos.partners.list(clinicId),
		repos.procedures.list(clinicId),
		repos.paymentMethods.list(clinicId),
		repos.expenseSeries.list(clinicId),
	]);
	const { appointments, receipts, invoices } = period;
	const summary = monthlySummary({
		month,
		appointments,
		receipts,
		invoices,
		expensesCents: resultExpensesIn(period.expenses, month, period.kindOf),
	});
	const procedureName = nameById(procedures);
	const methodName = nameById(methods);
	return {
		month,
		forecast: isForecastMonth(month, today),
		summary,
		transfers: transferRows(partners, summary.partners),
		invoiceCount: invoices.length,
		bySource: receivedBySource(receipts),
		byProcedure: billedByProcedure(appointments).map((row) => ({
			...row,
			procedureName: procedureName(row.procedureId),
		})),
		byMethod: totalsByMethod(
			receipts.map((receipt) => ({
				...receipt,
				paymentMethodName: methodName(receipt.paymentMethodId),
			})),
		),
		expenses: expensesByCategory(period, month),
		missingRecurring: missingRecurring(
			series,
			{ from: month, to: month },
			context.today,
		),
	};
}
