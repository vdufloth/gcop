import { z } from "zod";
import { settlement } from "../domain/appointment.ts";
import {
	addCells,
	type CashCharge,
	expenseCells,
	receivableCells,
	runningTotal,
} from "../domain/cash-flow.ts";
import type { ExpenseGroupKind } from "../domain/chart-of-accounts.ts";
import {
	addMonths,
	firstDayOf,
	isInMonth,
	lastDayOf,
	monthsOfYear,
	type YearMonth,
} from "../domain/dates.ts";
import { invoiceTotals } from "../domain/invoice.ts";
import type { Cents } from "../domain/money.ts";
import { isForecastMonth, monthlySummaries } from "../domain/summary.ts";
import type { Expense, Repositories, StatementInvoice } from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { type MissingRecurring, missingRecurring } from "./expense-series.ts";
import { listExpectedRevenue } from "./other-revenues.ts";
import { readPeriodRecords } from "./period-records.ts";
import { currentMonth } from "./shared.ts";
import { currentYear, optionalYear } from "./year.ts";
import "./zod-setup.ts";

type Repos = Pick<
	Repositories,
	| "appointments"
	| "receipts"
	| "invoices"
	| "expenses"
	| "expenseSeries"
	| "chartOfAccounts"
	| "paymentMethods"
	| "otherRevenues"
>;

export const getCashFlowInput = z.object({ year: optionalYear }).default({});
export type GetCashFlowInput = z.input<typeof getCashFlowInput>;

/** A line of the grid: twelve amounts and their total. */
export interface CashFlowLine {
	id: string;
	label: string;
	cells: Cents[];
	totalCents: Cents;
}

export interface CashFlowGroup extends CashFlowLine {
	kind: ExpenseGroupKind;
	/** Its categories with any movement in the year, by name. */
	categories: CashFlowLine[];
}

export interface CashFlowYear {
	year: number;
	months: YearMonth[];
	currentMonth: YearMonth;
	/** Per month: after the current one, a forecast. */
	forecast: boolean[];
	/** Received, by payment method (largest first). */
	inflows: CashFlowLine;
	byMethod: CashFlowLine[];
	/** Commissions (month of the receipt) and material (month of the appointment). */
	transfers: CashFlowGroup;
	/** The chart's groups with any movement in the year, in their order. */
	groups: CashFlowGroup[];
	outflows: CashFlowLine;
	/** Inflows − outflows, month by month, and its running total in the year. */
	balance: CashFlowLine;
	cumulative: Cents[];
	/** Unpaid expenses due in each month up to the current one (no money left yet). */
	unpaid: CashFlowLine;
	/**
	 * The tax falling due in each month: that of the invoices issued in the month
	 * before (January reads December). A reference, not added.
	 */
	taxReference: CashFlowLine;
	/**
	 * Open charges (balances of appointments and other revenue expected), in the
	 * month they may come in (`receivableCells`). A reference, not added to
	 * anything.
	 */
	receivable: CashFlowLine;
	/** What this year lacks of the recurring expenses; null when nothing. */
	missingRecurring: MissingRecurring | null;
}

function line(id: string, label: string, cells: Cents[]): CashFlowLine {
	return { id, label, cells, totalCents: cells.reduce((sum, cell) => sum + cell, 0) };
}

function hasMovement(cells: readonly Cents[]): boolean {
	return cells.some((cell) => cell !== 0);
}

/** The tax of the invoices issued in the month before, when it falls due. */
function taxDueIn(month: YearMonth, invoices: StatementInvoice[]): Cents {
	const issuedIn = addMonths(month, -1);
	return invoiceTotals(invoices.filter((each) => isInMonth(each.issueDate, issuedIn)))
		.taxCents;
}

/** Expenses the cash flow of `months` may show: paid in them, or due in them. */
async function expensesOfYear(
	repos: Repos,
	clinicId: string,
	months: YearMonth[],
): Promise<Expense[]> {
	const range = {
		from: firstDayOf(months[0] as YearMonth),
		to: lastDayOf(months[months.length - 1] as YearMonth),
	};
	const [paid, due] = await Promise.all([
		repos.expenses.listByPaidDate(clinicId, range),
		repos.expenses.listByDueDate(clinicId, range),
	]);
	const byId = new Map([...paid, ...due].map((expense) => [expense.id, expense]));
	return [...byId.values()];
}

/** Everything still to be received, of any month ("Cobranças em aberto"). */
async function openCharges(
	repos: Repos,
	context: ClinicContext,
): Promise<CashCharge[]> {
	const [appointments, revenues] = await Promise.all([
		repos.appointments.list(context.clinic.id, { withBalance: true, order: "oldest" }),
		listExpectedRevenue(repos, context),
	]);
	return [
		...appointments.map(({ date, amountCents, receivedCents }) => ({
			date,
			amountCents: settlement(amountCents, receivedCents).openCents,
		})),
		...revenues.items.map(({ expectedDate, amountCents }) => ({
			date: expectedDate,
			amountCents,
		})),
	];
}

/**
 * The cash flow of a year (default: the clinic's current one): money in
 * (receipts, by payment method), money out (commissions and material as the
 * Resumo computes them, then the expenses by group and category) and the
 * balance. Expenses count on the day paid up to the current month and on
 * their due date after it.
 *
 * Example: `getCashFlow(repos, context, { year: 2027 })`.
 */
export async function getCashFlow(
	repos: Repos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<CashFlowYear> {
	const year = getCashFlowInput.parse(rawInput).year ?? currentYear(context);
	const months = monthsOfYear(year);
	const today = currentMonth(context);
	const clinicId = context.clinic.id;
	const [records, issued, expenses, groups, categories, methods, series, charges] =
		await Promise.all([
			readPeriodRecords(repos, clinicId, months as [YearMonth, ...YearMonth[]]),
			repos.invoices.listForStatement(clinicId, {
				from: firstDayOf(addMonths(months[0] as YearMonth, -1)),
				to: lastDayOf(months[months.length - 1] as YearMonth),
			}),
			expensesOfYear(repos, clinicId, months),
			repos.chartOfAccounts.listGroups(clinicId),
			repos.chartOfAccounts.listCategories(clinicId),
			repos.paymentMethods.list(clinicId),
			repos.expenseSeries.list(clinicId),
			// Nothing can still come in in a year that is over.
			year < currentYear(context) ? [] : openCharges(repos, context),
		]);
	const summaries = monthlySummaries({ months, ...records, expensesOf: () => 0 });
	const size = months.length;

	const methodNames = new Map(methods.map((method) => [method.id, method.name]));
	const methodCells = new Map<string, Cents[]>();
	for (const receipt of records.receipts) {
		const at = months.findIndex((month) => isInMonth(receipt.date, month));
		if (at < 0) continue;
		const key = receipt.paymentMethodId ?? "";
		const cells = methodCells.get(key) ?? months.map(() => 0);
		cells[at] = (cells[at] ?? 0) + receipt.amountCents;
		methodCells.set(key, cells);
	}
	const byMethod = [...methodCells]
		.map(([id, cells]) =>
			line(id || "none", methodNames.get(id) ?? "Forma não informada", cells),
		)
		.sort((a, b) => b.totalCents - a.totalCents);
	const inflows = line(
		"inflows",
		"Recebimentos",
		summaries.map((each) => each.receivedCents),
	);

	const commission = line(
		"commission",
		"Comissões",
		summaries.map((each) => each.commissionCents),
	);
	const material = line(
		"material",
		"Material",
		summaries.map((each) => each.materialCents),
	);
	const transfers: CashFlowGroup = {
		...line(
			"transfers",
			"Repasses a parceiros",
			addCells([commission.cells, material.cells], size),
		),
		kind: "result",
		categories: [commission, material].filter((each) => hasMovement(each.cells)),
	};

	const cells = expenseCells(expenses, months, today);
	const expenseGroups: CashFlowGroup[] = [];
	for (const group of groups) {
		const lines = categories
			.filter((category) => category.groupId === group.id)
			.map((category) =>
				line(
					category.id,
					category.name,
					cells.byCategory.get(category.id) ?? months.map(() => 0),
				),
			)
			.filter((each) => hasMovement(each.cells));
		if (lines.length === 0) continue;
		expenseGroups.push({
			...line(
				group.id,
				group.name,
				addCells(
					lines.map((each) => each.cells),
					size,
				),
			),
			kind: group.kind,
			categories: lines,
		});
	}

	const outflows = line(
		"outflows",
		"Saídas",
		addCells([transfers.cells, ...expenseGroups.map((group) => group.cells)], size),
	);
	const balance = line(
		"balance",
		"Saldo do mês",
		inflows.cells.map((cell, at) => cell - (outflows.cells[at] ?? 0)),
	);
	return {
		year,
		months,
		currentMonth: today,
		forecast: months.map((month) => isForecastMonth(month, today)),
		inflows,
		byMethod,
		transfers,
		groups: expenseGroups,
		outflows,
		balance,
		cumulative: runningTotal(balance.cells),
		unpaid: line("unpaid", "Ainda a pagar", cells.unpaid),
		taxReference: line(
			"tax",
			"Imposto das notas do mês anterior",
			months.map((month) => taxDueIn(month, issued)),
		),
		receivable: line(
			"receivable",
			"A receber",
			receivableCells(charges, months, today),
		),
		missingRecurring: missingRecurring(
			series,
			{ from: `${year}-01`, to: `${year}-12` },
			context.today,
		),
	};
}
