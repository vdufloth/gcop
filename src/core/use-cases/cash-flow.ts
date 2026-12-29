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
import { type Cents, sumCents } from "../domain/money.ts";
import { isForecastMonth, monthlySummaries } from "../domain/summary.ts";
import { transferCells } from "../domain/transfer-payment.ts";
import type {
	Expense,
	Repositories,
	StatementInvoice,
	TransferPayment,
} from "../ports/index.ts";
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
	| "transferPayments"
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
	/**
	 * What was paid to partners (month of the payment) and, of the transfers
	 * without a payment, commissions (month of the receipt) and material (month
	 * of the appointment), as the Resumo counts them; and the material of
	 * appointments without a partner, which nobody is paid for. See `transferCells`.
	 */
	transfers: CashFlowGroup;
	/** The chart's groups with any movement in the year, in their order. */
	groups: CashFlowGroup[];
	outflows: CashFlowLine;
	/** Inflows − outflows, month by month, and its running total in the year. */
	balance: CashFlowLine;
	cumulative: Cents[];
	/**
	 * No money left yet: unpaid expenses due in each month up to the current one,
	 * and what transfers paid short lack, in the month they fell due.
	 */
	unpaid: CashFlowLine;
	/** Of `unpaid`, what is of transfers paid short. */
	missingTransfersCents: Cents;
	/**
	 * What December's transfers paid short lack: it falls due in January, so it is
	 * in the next year's `unpaid` and in nothing of this one.
	 */
	missingNextYearCents: Cents;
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

/** The payments of the transfers of `months`, and those made in `year`. */
async function transferPaymentsOf(
	repos: Repos,
	clinicId: string,
	months: readonly YearMonth[],
	year: number,
): Promise<TransferPayment[]> {
	const [ofMonths, paid] = await Promise.all([
		repos.transferPayments.listOfMonths(clinicId, {
			from: months[0] as YearMonth,
			to: months[months.length - 1] as YearMonth,
		}),
		repos.transferPayments.listPaidBetween(clinicId, {
			from: `${year}-01-01`,
			to: `${year}-12-31`,
		}),
	]);
	const byId = new Map([...ofMonths, ...paid].map((payment) => [payment.id, payment]));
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
 * (receipts, by payment method), money out (transfers to partners, then the
 * expenses by group and category) and the balance. Expenses count on the day
 * paid up to the current month and on their due date after it; a transfer, on
 * the day paid or, without a payment, in the month the Resumo has it.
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
	// December of the year before too: its tax and its transfers fall due in January.
	const read: [YearMonth, ...YearMonth[]] = [
		addMonths(months[0] as YearMonth, -1),
		...months,
	];
	const today = currentMonth(context);
	const clinicId = context.clinic.id;
	const [records, payments, expenses, groups, categories, methods, series, charges] =
		await Promise.all([
			readPeriodRecords(repos, clinicId, read),
			transferPaymentsOf(repos, clinicId, read, year),
			expensesOfYear(repos, clinicId, months),
			repos.chartOfAccounts.listGroups(clinicId),
			repos.chartOfAccounts.listCategories(clinicId),
			repos.paymentMethods.list(clinicId),
			repos.expenseSeries.list(clinicId),
			// Nothing can still come in in a year that is over.
			year < currentYear(context) ? [] : openCharges(repos, context),
		]);
	const allSummaries = monthlySummaries({
		months: read,
		...records,
		expensesOf: () => 0,
	});
	const summaries = allSummaries.slice(1);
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

	const transferred = transferCells({ months, transfers: allSummaries, payments });
	const transferLines = [
		line("paid", "Pagos no mês, pela data do pagamento", transferred.paid),
		line("commission", "Comissões sem pagamento registrado", transferred.commission),
		line("material", "Material sem pagamento registrado", transferred.material),
		line("unassigned", "Material sem parceiro", transferred.unassigned),
	];
	const transfers: CashFlowGroup = {
		...line(
			"transfers",
			"Repasses a parceiros",
			addCells(
				transferLines.map((each) => each.cells),
				size,
			),
		),
		kind: "result",
		categories: transferLines.filter((each) => hasMovement(each.cells)),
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
		unpaid: line(
			"unpaid",
			"Ainda a pagar",
			addCells([cells.unpaid, transferred.missing], size),
		),
		missingTransfersCents: sumCents(transferred.missing),
		missingNextYearCents: transferred.missingAfterCents,
		taxReference: line(
			"tax",
			"Imposto das notas do mês anterior",
			months.map((month) => taxDueIn(month, records.invoices)),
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
