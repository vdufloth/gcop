/*
 * The expected figures of the clinic "exemplo", worked out from dataset.ts
 * with plain arithmetic. This file must never import `src/`: the specs compare
 * the screens with it, and a calculator that called the app's own functions
 * would compare the code with itself. The rules are the ones written in
 * docs/ai/regras-de-negocio.md.
 */
import {
	APPOINTMENTS,
	CURRENT_MONTH,
	EXPENSE_CATEGORIES,
	EXPENSE_SERIES,
	FOLLOW_UP_ALERT_DAYS,
	FOLLOW_UPS,
	INVOICES,
	type ModelAppointment,
	type ModelFollowUp,
	type ModelInvoice,
	type ModelReceipt,
	type ModelRevenue,
	ONE_OFF_EXPENSES,
	OTHER_REVENUES,
	PARTNERS,
	type PartnerKey,
	type PatientKey,
	TAX_RATE_BPS,
	TODAY,
	TRANSFER_DUE_DAY,
	TRANSFER_PAYMENTS,
} from "./dataset.ts";

/** A partner's key, or "none" for material of appointments without partner. */
export type TransferKey = PartnerKey | "none";

/** amount × rate, rounded to the cent (half up; amounts are never negative). */
export function share(amount: number, bps: number): number {
	return Math.floor((amount * bps + 5000) / 10000);
}

function sum(values: number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

function appointmentOf(key: string): ModelAppointment {
	const appointment = APPOINTMENTS.find((each) => each.key === key);
	if (!appointment)
		throw new Error(`Unknown appointment "${key}"; expected a key of APPOINTMENTS.`);
	return appointment;
}

function partnerRate(key: PartnerKey): number {
	const partner = PARTNERS.find((each) => each.key === key);
	if (!partner) throw new Error(`Unknown partner "${key}"; expected A, B or C.`);
	return partner.rateBps;
}

/** The terms the appointment has now, after the edit when there was one. */
export function currentTerms(appointment: ModelAppointment): {
	partner: PartnerKey | null;
	invoice: boolean;
	commissionBps: number;
} {
	const partner = appointment.editAfterFirstReceipt?.partner ?? appointment.partner;
	const invoice = appointment.editAfterFirstReceipt?.invoice ?? appointment.invoice;
	if (partner === null) return { partner, invoice, commissionBps: 0 };
	// A new partner brings her current rate; a typed rate stays with the first partner.
	const moved = partner !== appointment.partner;
	const typed = moved ? undefined : appointment.typedCommissionBps;
	return { partner, invoice, commissionBps: typed ?? partnerRate(partner) };
}

export interface Forecast {
	tax: number;
	commission: number;
	transfer: number;
	profit: number;
}

/** Forecast of an appointment: tax only with invoice, commission on the gross amount. */
export function forecastOf(key: string): Forecast {
	const appointment = appointmentOf(key);
	const terms = currentTerms(appointment);
	const tax = terms.invoice ? share(appointment.amount, TAX_RATE_BPS) : 0;
	const commission = share(appointment.amount, terms.commissionBps);
	const transfer = commission + appointment.material;
	return { tax, commission, transfer, profit: appointment.amount - tax - transfer };
}

export interface Settlement {
	received: number;
	open: number;
	overpaid: number;
	status: "Em aberto" | "Parcial" | "Pago";
}

function settle(appointment: ModelAppointment): Settlement {
	const received = sum(appointment.receipts.map((receipt) => receipt.amount));
	const open = Math.max(0, appointment.amount - received);
	const overpaid = Math.max(0, received - appointment.amount);
	const status = received <= 0 ? "Em aberto" : open === 0 ? "Pago" : "Parcial";
	return { received, open, overpaid, status };
}

export function settlementOf(key: string): Settlement {
	return settle(appointmentOf(key));
}

/** Commission of one receipt, from the terms it froze. */
export function receiptCommission(receipt: ModelReceipt): number {
	return share(receipt.amount, receipt.terms.commissionBps);
}

/** The invoices issued in a month, the newest first. */
export function invoicesOf(month: string): ModelInvoice[] {
	return INVOICES.filter((invoice) => invoice.issued.startsWith(month)).sort((a, b) =>
		b.issued.localeCompare(a.issued),
	);
}

export function invoiceTax(invoice: ModelInvoice): number {
	return share(invoice.amount, TAX_RATE_BPS);
}

/** Whether the invoices of an appointment cover its amount, whatever its date. */
export function invoiceStateOf(
	appointment: ModelAppointment,
): "none" | "pending" | "issued" {
	if (!currentTerms(appointment).invoice) return "none";
	const issued = INVOICES.filter((invoice) => invoice.of === appointment.key);
	const covered = sum(issued.map((invoice) => invoice.amount));
	return covered >= appointment.amount ? "issued" : "pending";
}

export interface PendingInvoice {
	key: string;
	date: string;
	amount: number;
	missing: number;
}

/**
 * What is marked "com nota" and its invoices do not cover: appointments up to today
 * and other revenue, received or not. The oldest first.
 */
export function pendingInvoices(): PendingInvoice[] {
	const sources = [
		...APPOINTMENTS.filter((appointment) => appointment.date <= TODAY).map(
			(appointment) => ({
				key: appointment.key,
				date: appointment.date,
				amount: appointment.amount,
				invoice: currentTerms(appointment).invoice,
			}),
		),
		...OTHER_REVENUES.map((revenue) => ({
			key: revenue.key,
			date: revenue.date ?? revenue.expected ?? "",
			amount: revenue.amount,
			invoice: revenue.terms.invoice,
		})),
	];
	return sources
		.filter((source) => source.invoice)
		.map(({ key, date, amount }) => {
			const issued = INVOICES.filter((invoice) => invoice.of === key);
			const missing = amount - sum(issued.map((invoice) => invoice.amount));
			return { key, date, amount, missing };
		})
		.filter((source) => source.missing > 0)
		.sort((a, b) => a.date.localeCompare(b.date));
}

/** The other revenue that arrived, as receipts. */
function arrivedRevenues(): (ModelReceipt & { key: string })[] {
	return OTHER_REVENUES.flatMap(({ key, date, amount, method, terms }) =>
		date === null ? [] : [{ key, date, amount, method, terms }],
	);
}

/** Every receipt: those of the appointments, then other revenue that arrived. */
function allReceipts(): ModelReceipt[] {
	return [
		...APPOINTMENTS.flatMap((appointment) => appointment.receipts),
		...arrivedRevenues(),
	];
}

/** Other revenue still to arrive, the earliest expected first. */
export function expectedRevenues(): (ModelRevenue & { overdue: boolean })[] {
	return OTHER_REVENUES.filter((revenue) => revenue.date === null)
		.map((revenue) => ({ ...revenue, overdue: (revenue.expected ?? "") < TODAY }))
		.sort((a, b) => (a.expected ?? "").localeCompare(b.expected ?? ""));
}

/** Appointments that still have a balance, oldest first. */
export function openAppointments(): { key: string; open: number }[] {
	return APPOINTMENTS.map((appointment) => ({
		key: appointment.key,
		date: appointment.date,
		...settle(appointment),
	}))
		.filter((appointment) => appointment.open > 0)
		.sort((a, b) => a.date.localeCompare(b.date))
		.map(({ key, open }) => ({ key, open }));
}

/** The last month recurring expenses are generated to, seen from TODAY. */
export const SERIES_HORIZON = "2028-12";

function daysIn(month: string): number {
	const [year, monthNumber] = month.split("-").map(Number) as [number, number];
	return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/** The month after `month`. */
export function nextMonth(month: string): string {
	const [year, monthNumber] = month.split("-").map(Number) as [number, number];
	return monthNumber === 12
		? `${year + 1}-01`
		: `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
}

/** The due date in `month` on day `day`, or on its last day when shorter. */
export function dueDateIn(month: string, day: number): string {
	return `${month}-${String(Math.min(day, daysIn(month))).padStart(2, "0")}`;
}

/** One expense as the screens list it. */
export interface ExpenseInstance {
	key: string;
	description: string;
	category: string;
	group: string;
	kind: "result" | "cash_only";
	amount: number;
	due: string;
	paid: string | null;
	recurring: boolean;
}

function categoryOf(category: string): { group: string; kind: "result" | "cash_only" } {
	const found = EXPENSE_CATEGORIES[category];
	if (!found)
		throw new Error(`Model: category "${category}" is not in EXPENSE_CATEGORIES.`);
	return found;
}

/** Every expense of the clinic: the recurring ones month by month, then the one-off ones. */
export function allExpenses(): ExpenseInstance[] {
	const all: ExpenseInstance[] = [];
	for (const series of EXPENSE_SERIES) {
		const last = series.until ?? SERIES_HORIZON;
		for (let month = series.from; month <= last; month = nextMonth(month)) {
			const due = dueDateIn(month, series.dueDay);
			const paid = series.paidThrough !== null && month <= series.paidThrough;
			all.push({
				key: `${series.key}:${month}`,
				description: series.description,
				category: series.category,
				...categoryOf(series.category),
				amount: series.changed[month] ?? series.amount,
				due,
				paid: paid ? due : null,
				recurring: true,
			});
		}
	}
	for (const expense of ONE_OFF_EXPENSES) {
		all.push({
			key: expense.key,
			description: expense.description,
			category: expense.category,
			...categoryOf(expense.category),
			amount: expense.amount,
			due: expense.due,
			paid: expense.paid,
			recurring: false,
		});
	}
	return all;
}

/** The expenses due in a month, paid or not (what the Despesas screen lists). */
export function expensesDueIn(month: string): ExpenseInstance[] {
	return allExpenses().filter((expense) => expense.due.startsWith(month));
}

/** Paid, overdue (unpaid, due before today) or due. */
export function expenseStatus(expense: ExpenseInstance): "paid" | "overdue" | "due" {
	if (expense.paid !== null) return "paid";
	return expense.due < TODAY ? "overdue" : "due";
}

export interface ExpenseCategoryLine {
	category: string;
	group: string;
	amount: number;
	count: number;
}

/** The Resumo's expenses of a month: due in it, of "result" groups, by category. */
export function expenseLines(month: string): ExpenseCategoryLine[] {
	const lines = new Map<string, ExpenseCategoryLine>();
	for (const expense of expensesDueIn(month)) {
		if (expense.kind !== "result") continue;
		const line = lines.get(expense.category) ?? {
			category: expense.category,
			group: expense.group,
			amount: 0,
			count: 0,
		};
		line.amount += expense.amount;
		line.count += 1;
		lines.set(expense.category, line);
	}
	return [...lines.values()].sort((a, b) => b.amount - a.amount);
}

export function expensesOf(month: string): number {
	return sum(expenseLines(month).map((line) => line.amount));
}

export function monthsOf(year: number): string[] {
	return Array.from(
		{ length: 12 },
		(_, index) => `${year}-${String(index + 1).padStart(2, "0")}`,
	);
}

/**
 * Where an expense falls in the cash flow: the month paid; unpaid, its due
 * month when after the current one; otherwise nowhere (still to pay).
 */
function cashMonthOf(expense: ExpenseInstance): string | null {
	if (expense.paid !== null) return expense.paid.slice(0, 7);
	const due = expense.due.slice(0, 7);
	return due > CURRENT_MONTH ? due : null;
}

export interface CashFlowGroupModel {
	cells: number[];
	categories: Record<string, number[]>;
}

export interface CashFlowModel {
	inflows: number[];
	byMethod: Record<string, number[]>;
	/** Transfers with a payment, in the month they were paid. */
	paidTransfers: number[];
	/** The others, in the month they are of. */
	commission: number[];
	material: number[];
	/** Material of appointments without a partner, which nobody is paid for. */
	unassigned: number[];
	transfers: number[];
	/** Only the groups with movement, by name. */
	groups: Record<string, CashFlowGroupModel>;
	outflows: number[];
	balance: number[];
	cumulative: number[];
	unpaid: number[];
	/** What December's short payments lack: due in the next year. */
	missingNextYear: number;
	/** Open charges, for reference: in no other figure. */
	receivable: number[];
	tax: number[];
}

/**
 * The open charges by the month they may come in: a date up to the current
 * month (overdue or not) counts in the current month, a later one in its own.
 */
function receivableOf(months: string[]): number[] {
	const { charges } = openCharges();
	return months.map((month) => {
		const isHere = ({ date }: OpenChargeModel) => {
			const dated = date.slice(0, 7);
			return month === CURRENT_MONTH
				? dated <= month
				: month > CURRENT_MONTH && dated === month;
		};
		return sum(charges.filter(isHere).map((charge) => charge.amount));
	});
}

export interface TransferPaid {
	/** "none": nothing to pay. */
	status: "none" | "due" | "overdue" | "paid" | "underpaid" | "overpaid";
	due: string;
	daysLate: number;
	paid: { on: string; amount: number } | null;
	missing: number;
	excess: number;
}

/** How a partner's transfer of a month stands today, against its payment. */
export function transferPaid(partner: PartnerKey, month: string): TransferPaid {
	const total = monthSummary(month).transfers[partner]?.total ?? 0;
	const due = dueDateIn(nextMonth(month), TRANSFER_DUE_DAY);
	const found = TRANSFER_PAYMENTS.find(
		(each) => each.partner === partner && each.month === month,
	);
	const rest = { due, daysLate: 0, paid: null, missing: 0, excess: 0 };
	if (!found) {
		if (total === 0) return { ...rest, status: "none" };
		const daysLate = Math.max(0, -daysFromToday(due));
		return {
			...rest,
			status: daysLate > 0 ? "overdue" : "due",
			daysLate,
			missing: total,
		};
	}
	const missing = Math.max(0, total - found.amount);
	const excess = Math.max(0, found.amount - total);
	const status = missing > 0 ? "underpaid" : excess > 0 ? "overpaid" : "paid";
	const paid = { on: found.paid, amount: found.amount };
	return { ...rest, status, paid, missing, excess };
}

/** The transfers in the cash flow of these months, and what short payments lack. */
function transfersInCash(months: string[]) {
	const zeros = () => months.map(() => 0);
	const paid = zeros();
	const missing = zeros();
	const add = (cells: number[], month: string, amount: number) => {
		const at = months.indexOf(month);
		if (at >= 0) cells[at] = (cells[at] ?? 0) + amount;
	};
	for (const payment of TRANSFER_PAYMENTS) {
		add(paid, payment.paid.slice(0, 7), payment.amount);
		const settled = transferPaid(payment.partner, payment.month);
		// What was not paid is in no month's balance: it waits where it fell due.
		add(missing, settled.due.slice(0, 7), settled.missing);
	}
	const unpaidOf = (month: string, part: "commission" | "material") =>
		sum(
			Object.entries(monthSummary(month).transfers)
				.filter(
					([key]) =>
						key !== "none" &&
						!TRANSFER_PAYMENTS.some(
							(each) => each.partner === key && each.month === month,
						),
				)
				.map(([, line]) => line[part]),
		);
	return {
		paid,
		missing,
		commission: months.map((month) => unpaidOf(month, "commission")),
		material: months.map((month) => unpaidOf(month, "material")),
		unassigned: months.map((month) => monthSummary(month).transfers.none?.total ?? 0),
		missingNextYear: sum(
			TRANSFER_PAYMENTS.filter((each) => each.month === months.at(-1)).map(
				(each) => transferPaid(each.partner, each.month).missing,
			),
		),
	};
}

/** The cash flow of a year (docs/ai/regras-de-negocio.md, "Fluxo de caixa"). */
export function cashFlow(year: number): CashFlowModel {
	const months = monthsOf(year);
	const zeros = () => months.map(() => 0);
	const summaries = months.map(monthSummary);
	const byMethod: Record<string, number[]> = {};
	months.forEach((month, at) => {
		for (const [label, line] of Object.entries(receivedByMethod(month))) {
			const cells = byMethod[label] ?? zeros();
			cells[at] = (cells[at] ?? 0) + line.received;
			byMethod[label] = cells;
		}
	});
	const groups: Record<string, CashFlowGroupModel> = {};
	const unpaid = zeros();
	for (const expense of allExpenses()) {
		const cash = cashMonthOf(expense);
		if (cash === null) {
			const at = months.indexOf(expense.due.slice(0, 7));
			if (at >= 0) unpaid[at] = (unpaid[at] ?? 0) + expense.amount;
			continue;
		}
		const at = months.indexOf(cash);
		if (at < 0) continue;
		const group = groups[expense.group] ?? { cells: zeros(), categories: {} };
		const category = group.categories[expense.category] ?? zeros();
		group.cells[at] = (group.cells[at] ?? 0) + expense.amount;
		category[at] = (category[at] ?? 0) + expense.amount;
		group.categories[expense.category] = category;
		groups[expense.group] = group;
	}
	const {
		paid: paidTransfers,
		missing,
		commission,
		material,
		unassigned,
		missingNextYear,
	} = transfersInCash(months);
	const transfers = months.map((_, at) =>
		sum([paidTransfers, commission, material, unassigned].map((row) => row[at] ?? 0)),
	);
	const outflows = months.map(
		(_, at) =>
			(transfers[at] ?? 0) +
			sum(Object.values(groups).map((group) => group.cells[at] ?? 0)),
	);
	const inflows = summaries.map((month) => month.received);
	const balance = months.map((_, at) => (inflows[at] ?? 0) - (outflows[at] ?? 0));
	let running = 0;
	const cumulative = balance.map((cell) => {
		running += cell;
		return running;
	});
	return {
		inflows,
		byMethod,
		paidTransfers,
		commission,
		material,
		unassigned,
		transfers,
		groups,
		outflows,
		balance,
		cumulative,
		unpaid: unpaid.map((cents, at) => cents + (missing[at] ?? 0)),
		missingNextYear,
		receivable: receivableOf(months),
		// Due in the month after the invoices: January pays December's.
		tax: [`${year - 1}-12`, ...months.slice(0, -1)].map(
			(month) => monthSummary(month).tax,
		),
	};
}

export interface TransferLine {
	commission: number;
	material: number;
	total: number;
}

export interface MonthSummary {
	month: string;
	appointments: number;
	/** "Valor dos atendimentos": received or not. */
	value: number;
	/** "Faturamento": the invoices issued in the month. */
	revenue: number;
	open: number;
	overpaid: number;
	material: number;
	received: number;
	tax: number;
	commission: number;
	/** Only the lines that exist in the month (a 0% receipt opens the partner's line). */
	transfers: Partial<Record<TransferKey, TransferLine>>;
	transferTotal: number;
	profitBeforeExpenses: number;
	expenses: number;
	netProfit: number;
	/** Whether the month comes after the current one. */
	forecast: boolean;
}

function lineOf(summary: MonthSummary, key: TransferKey): TransferLine {
	const line = summary.transfers[key] ?? { commission: 0, material: 0, total: 0 };
	summary.transfers[key] = line;
	return line;
}

function addAppointment(summary: MonthSummary, appointment: ModelAppointment): void {
	const settled = settle(appointment);
	summary.appointments += 1;
	summary.value += appointment.amount;
	summary.open += settled.open;
	summary.overpaid += settled.overpaid;
	summary.material += appointment.material;
	if (appointment.material === 0) return;
	// Material goes whole to the appointment's current partner, in the appointment's month.
	const line = lineOf(summary, currentTerms(appointment).partner ?? "none");
	line.material += appointment.material;
	line.total += appointment.material;
}

function addReceipt(summary: MonthSummary, receipt: ModelReceipt): void {
	const commission = receiptCommission(receipt);
	summary.received += receipt.amount;
	summary.commission += commission;
	if (receipt.terms.partner === null) return;
	const line = lineOf(summary, receipt.terms.partner);
	line.commission += commission;
	line.total += commission;
}

/**
 * The monthly summary: appointments by their date, money by the receipt's date,
 * revenue and tax by the invoice's.
 */
export function monthSummary(month: string): MonthSummary {
	const summary: MonthSummary = {
		month,
		appointments: 0,
		value: 0,
		revenue: 0,
		open: 0,
		overpaid: 0,
		material: 0,
		received: 0,
		tax: 0,
		commission: 0,
		transfers: {},
		transferTotal: 0,
		profitBeforeExpenses: 0,
		expenses: expensesOf(month),
		netProfit: 0,
		forecast: month > CURRENT_MONTH,
	};
	for (const appointment of APPOINTMENTS) {
		if (appointment.date.startsWith(month)) addAppointment(summary, appointment);
	}
	for (const receipt of allReceipts()) {
		if (receipt.date.startsWith(month)) addReceipt(summary, receipt);
	}
	for (const invoice of invoicesOf(month)) {
		summary.revenue += invoice.amount;
		summary.tax += invoiceTax(invoice);
	}
	summary.transferTotal = summary.commission + summary.material;
	summary.profitBeforeExpenses =
		summary.received - summary.tax - summary.commission - summary.material;
	summary.netProfit = summary.profitBeforeExpenses - summary.expenses;
	return summary;
}

export type YearTotals = Omit<MonthSummary, "month" | "forecast" | "transfers"> & {
	transfers: Partial<Record<TransferKey, number>>;
};

const SUMMED: (keyof YearTotals & keyof MonthSummary)[] = [
	"appointments",
	"value",
	"revenue",
	"open",
	"overpaid",
	"material",
	"received",
	"tax",
	"commission",
	"transferTotal",
	"profitBeforeExpenses",
	"expenses",
	"netProfit",
];

function emptyTotals(): YearTotals {
	return {
		appointments: 0,
		value: 0,
		revenue: 0,
		open: 0,
		overpaid: 0,
		material: 0,
		received: 0,
		tax: 0,
		commission: 0,
		transfers: {},
		transferTotal: 0,
		profitBeforeExpenses: 0,
		expenses: 0,
		netProfit: 0,
	};
}

function addMonth(totals: YearTotals, month: MonthSummary): void {
	for (const column of SUMMED) {
		(totals[column] as number) += month[column] as number;
	}
	for (const [key, line] of Object.entries(month.transfers)) {
		const transferKey = key as TransferKey;
		totals.transfers[transferKey] = (totals.transfers[transferKey] ?? 0) + line.total;
	}
}

export interface YearStatement {
	months: MonthSummary[];
	/** Sum of the months up to the current one; null in a year that has not started. */
	totals: YearTotals | null;
	/** The last month in the totals. */
	totalsThrough: string | null;
	/**
	 * Some month received more than an appointment's amount: the table then has a
	 * last column, "Pago a mais", which "Em aberto" does not net.
	 */
	overpaid: boolean;
}

/** The year table: forecast months stay out of the totals. */
export function yearStatement(year: number): YearStatement {
	const months = monthsOf(year).map(monthSummary);
	const overpaid = months.some((month) => month.overpaid > 0);
	const realized = months.filter((month) => !month.forecast);
	if (realized.length === 0) {
		return { months, totals: null, totalsThrough: null, overpaid };
	}
	const totals = emptyTotals();
	for (const month of realized) addMonth(totals, month);
	const totalsThrough = realized[realized.length - 1].month;
	return { months, totals, totalsThrough, overpaid };
}

/** Partners with a transfer column or row in a set of months: active, or with movement. */
export function transferKeysOf(months: MonthSummary[]): TransferKey[] {
	const moved = (key: TransferKey) => months.some((month) => month.transfers[key]);
	const partners: TransferKey[] = PARTNERS.filter(
		(partner) => partner.active || moved(partner.key),
	).map((partner) => partner.key);
	return moved("none") ? [...partners, "none"] : partners;
}

export interface CommissionLine {
	/** The key of the appointment or of the other revenue. */
	key: string;
	receivedOn: string;
	amount: number;
	commissionBps: number;
	commission: number;
}

export interface PartnerReport {
	commissions: CommissionLine[];
	materials: { appointment: string; amount: number }[];
	commissionTotal: number;
	materialTotal: number;
	total: number;
}

/** A partner's statement of a month: receipts frozen with her, material of her appointments. */
export function partnerReport(partner: PartnerKey, month: string): PartnerReport {
	const commissions: CommissionLine[] = [];
	const materials: { appointment: string; amount: number }[] = [];
	const paid = [
		...APPOINTMENTS.flatMap((appointment) =>
			appointment.receipts.map((receipt) => ({ ...receipt, key: appointment.key })),
		),
		...arrivedRevenues(),
	];
	for (const receipt of paid) {
		if (receipt.terms.partner !== partner || !receipt.date.startsWith(month)) continue;
		commissions.push({
			key: receipt.key,
			receivedOn: receipt.date,
			amount: receipt.amount,
			commissionBps: receipt.terms.commissionBps,
			commission: receiptCommission(receipt),
		});
	}
	commissions.sort((a, b) => a.receivedOn.localeCompare(b.receivedOn));
	for (const appointment of APPOINTMENTS) {
		const hers = currentTerms(appointment).partner === partner;
		if (hers && appointment.material > 0 && appointment.date.startsWith(month)) {
			materials.push({ appointment: appointment.key, amount: appointment.material });
		}
	}
	const commissionTotal = sum(commissions.map((line) => line.commission));
	const materialTotal = sum(materials.map((line) => line.amount));
	return {
		commissions,
		materials,
		commissionTotal,
		materialTotal,
		total: commissionTotal + materialTotal,
	};
}

export type FollowUpGroup = "overdue" | "upcoming" | "undated" | "later" | "done";

/** Days from today to an ISO date (negative when it is past). */
export function daysFromToday(date: string): number {
	const day = (iso: string) =>
		Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8));
	return Math.round((day(date) - day(TODAY)) / 86_400_000);
}

export function followUpGroupOf(followUp: ModelFollowUp): FollowUpGroup {
	if (followUp.status === "attended" || followUp.status === "dropped") return "done";
	if (followUp.dueDate === null) return "undated";
	const days = daysFromToday(followUp.dueDate);
	if (days < 0) return "overdue";
	return days <= FOLLOW_UP_ALERT_DAYS ? "upcoming" : "later";
}

/** The follow-ups of each tab, in the dataset's order. */
export function followUpGroups(): Record<FollowUpGroup, ModelFollowUp[]> {
	const groups: Record<FollowUpGroup, ModelFollowUp[]> = {
		overdue: [],
		upcoming: [],
		undated: [],
		later: [],
		done: [],
	};
	for (const followUp of FOLLOW_UPS) groups[followUpGroupOf(followUp)].push(followUp);
	return groups;
}

export interface UpcomingVisitModel {
	date: string;
	patient: PatientKey;
	/** Absent for an appointment. */
	followUp?: ModelFollowUp;
}

/**
 * Who comes from today to the last day of the alert: open follow-ups, and
 * appointments from tomorrow on. One patient on one day counts once.
 */
export function upcomingVisits(): UpcomingVisitModel[] {
	const visits: UpcomingVisitModel[] = [];
	for (const { date, patient } of APPOINTMENTS) {
		const days = daysFromToday(date);
		if (days >= 1 && days <= FOLLOW_UP_ALERT_DAYS) visits.push({ date, patient });
	}
	for (const followUp of followUpGroups().upcoming) {
		const { dueDate: date, patient } = followUp;
		const planned = visits.some(
			(each) => each.date === date && each.patient === patient,
		);
		if (date !== null && !planned) visits.push({ date, patient, followUp });
	}
	return visits.sort((a, b) => a.date.localeCompare(b.date));
}

export interface OpenChargeModel {
	date: string;
	amount: number;
	overdue: boolean;
	/** The patient of an appointment; absent for other revenue. */
	patient?: PatientKey;
}

/** All that is still to be received, late revenue first, and its total. */
export function openCharges(): { charges: OpenChargeModel[]; total: number } {
	const charges: OpenChargeModel[] = [
		...openAppointments().map(({ key, open }) => {
			const { date, patient } = appointmentOf(key);
			return { date, patient, amount: open, overdue: false };
		}),
		...expectedRevenues().map(({ expected, amount, overdue }) => ({
			date: expected ?? "",
			amount,
			overdue,
		})),
	];
	const late = charges.filter((charge) => charge.overdue);
	const others = charges.filter((charge) => !charge.overdue);
	const byDate = (a: OpenChargeModel, b: OpenChargeModel) =>
		a.date.localeCompare(b.date);
	return {
		charges: [...late.sort(byDate), ...others.sort(byDate)],
		total: sum(charges.map((charge) => charge.amount)),
	};
}

/** What the patient list says of a patient's visits. */
export interface PatientVisits {
	/** The latest appointment dated up to today; null with none. */
	lastAppointment: string | null;
	/**
	 * The earliest due date among the open follow-ups: null when they are all
	 * undated, undefined when there is no open one.
	 */
	nextDue: string | null | undefined;
}

export function patientVisits(patient: PatientKey): PatientVisits {
	const visits = APPOINTMENTS.filter(
		(appointment) => appointment.patient === patient && appointment.date <= TODAY,
	).map((appointment) => appointment.date);
	const open = FOLLOW_UPS.filter(
		(followUp) => followUp.patient === patient && followUpGroupOf(followUp) !== "done",
	);
	const dated = open.flatMap((followUp) =>
		followUp.dueDate ? [followUp.dueDate] : [],
	);
	return {
		lastAppointment: visits.sort().at(-1) ?? null,
		nextDue: open.length === 0 ? undefined : (dated.sort()[0] ?? null),
	};
}

/**
 * A patient's age today as the list words it: whole years, or whole months
 * before the first birthday.
 */
export function ageText(birthDate: string): string {
	const [year, month, day] = birthDate.split("-").map(Number) as number[];
	const [nowYear, nowMonth, nowDay] = TODAY.split("-").map(Number) as number[];
	let months = (nowYear - year) * 12 + (nowMonth - month);
	if (nowDay < day) months -= 1;
	if (months < 12) return months === 1 ? "1 mês" : `${months} meses`;
	const years = Math.floor(months / 12);
	return years === 1 ? "1 ano" : `${years} anos`;
}

export interface SourceLine {
	receipts: number;
	received: number;
}

/** What came in in a month, from appointments and from other revenue. */
export function receivedBySource(
	month: string,
): Record<"appointment" | "other", SourceLine> {
	const lineFor = (receipts: ModelReceipt[]): SourceLine => {
		const ofMonth = receipts.filter((receipt) => receipt.date.startsWith(month));
		return {
			receipts: ofMonth.length,
			received: sum(ofMonth.map((receipt) => receipt.amount)),
		};
	};
	return {
		appointment: lineFor(APPOINTMENTS.flatMap((appointment) => appointment.receipts)),
		other: lineFor(arrivedRevenues()),
	};
}

/** Value of the month's appointments per procedure label: `{ Limpeza: { appointments, billed } }`. */
export function valueByProcedure(
	month: string,
): Record<string, { appointments: number; billed: number }> {
	const lines: Record<string, { appointments: number; billed: number }> = {};
	for (const appointment of APPOINTMENTS) {
		if (!appointment.date.startsWith(month)) continue;
		const label = appointment.procedure ?? "Sem procedimento";
		const line = lines[label] ?? { appointments: 0, billed: 0 };
		lines[label] = {
			appointments: line.appointments + 1,
			billed: line.billed + appointment.amount,
		};
	}
	return lines;
}

/** Receipts of the month per payment method label; none is "Forma não informada". */
export function receivedByMethod(
	month: string,
): Record<string, { receipts: number; received: number }> {
	const lines: Record<string, { receipts: number; received: number }> = {};
	for (const receipt of allReceipts()) {
		if (!receipt.date.startsWith(month)) continue;
		const label = receipt.method ?? "Forma não informada";
		const line = lines[label] ?? { receipts: 0, received: 0 };
		lines[label] = {
			receipts: line.receipts + 1,
			received: line.received + receipt.amount,
		};
	}
	return lines;
}
