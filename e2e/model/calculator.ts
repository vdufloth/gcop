/*
 * The expected figures of the clinic "exemplo", worked out from dataset.ts
 * with plain arithmetic. This file must never import `src/`: the specs compare
 * the screens with it, and a calculator that called the app's own functions
 * would compare the code with itself. The rules are the ones written in
 * docs/ai/regras-de-negocio.md.
 */
import {
	CURRENT_MONTH,
	ENTRIES,
	EXPENSE_CATEGORIES,
	EXPENSE_SERIES,
	FOLLOW_UP_ALERT_DAYS,
	FOLLOW_UPS,
	INVOICES,
	type ModelEntry,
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
} from "./dataset.ts";

/** A partner's key, or "none" for material of entries without partner. */
export type TransferKey = PartnerKey | "none";

/** amount × rate, rounded to the cent (half up; amounts are never negative). */
export function share(amount: number, bps: number): number {
	return Math.floor((amount * bps + 5000) / 10000);
}

function sum(values: number[]): number {
	return values.reduce((total, value) => total + value, 0);
}

function entryOf(key: string): ModelEntry {
	const entry = ENTRIES.find((each) => each.key === key);
	if (!entry) throw new Error(`Unknown entry "${key}"; expected a key of ENTRIES.`);
	return entry;
}

function partnerRate(key: PartnerKey): number {
	const partner = PARTNERS.find((each) => each.key === key);
	if (!partner) throw new Error(`Unknown partner "${key}"; expected A, B or C.`);
	return partner.rateBps;
}

/** The terms the entry has now, after the edit when there was one. */
export function currentTerms(entry: ModelEntry): {
	partner: PartnerKey | null;
	invoice: boolean;
	commissionBps: number;
} {
	const partner = entry.editAfterFirstReceipt?.partner ?? entry.partner;
	const invoice = entry.editAfterFirstReceipt?.invoice ?? entry.invoice;
	if (partner === null) return { partner, invoice, commissionBps: 0 };
	// A new partner brings her current rate; a typed rate stays with the first partner.
	const moved = partner !== entry.partner;
	const typed = moved ? undefined : entry.typedCommissionBps;
	return { partner, invoice, commissionBps: typed ?? partnerRate(partner) };
}

export interface Forecast {
	tax: number;
	commission: number;
	transfer: number;
	profit: number;
}

/** Forecast of an entry: tax only with invoice, commission on the gross amount. */
export function forecastOf(key: string): Forecast {
	const entry = entryOf(key);
	const terms = currentTerms(entry);
	const tax = terms.invoice ? share(entry.amount, TAX_RATE_BPS) : 0;
	const commission = share(entry.amount, terms.commissionBps);
	const transfer = commission + entry.material;
	return { tax, commission, transfer, profit: entry.amount - tax - transfer };
}

export interface Settlement {
	received: number;
	open: number;
	overpaid: number;
	status: "Em aberto" | "Parcial" | "Pago";
}

function settle(entry: ModelEntry): Settlement {
	const received = sum(entry.receipts.map((receipt) => receipt.amount));
	const open = Math.max(0, entry.amount - received);
	const overpaid = Math.max(0, received - entry.amount);
	const status = received <= 0 ? "Em aberto" : open === 0 ? "Pago" : "Parcial";
	return { received, open, overpaid, status };
}

export function settlementOf(key: string): Settlement {
	return settle(entryOf(key));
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

export interface PendingInvoice {
	key: string;
	date: string;
	amount: number;
	missing: number;
}

/**
 * What is marked "com nota" and its invoices do not cover: entries up to today
 * and other revenue, received or not. The oldest first.
 */
export function pendingInvoices(): PendingInvoice[] {
	const sources = [
		...ENTRIES.filter((entry) => entry.date <= TODAY).map((entry) => ({
			key: entry.key,
			date: entry.date,
			amount: entry.amount,
			invoice: currentTerms(entry).invoice,
		})),
		...OTHER_REVENUES.map((revenue) => ({
			key: revenue.key,
			date: revenue.expected ?? revenue.date ?? "",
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

/** Every receipt: those of the entries, then other revenue that arrived. */
function allReceipts(): ModelReceipt[] {
	return [...ENTRIES.flatMap((entry) => entry.receipts), ...arrivedRevenues()];
}

/** Other revenue still to arrive, the earliest expected first. */
export function expectedRevenues(): (ModelRevenue & { overdue: boolean })[] {
	return OTHER_REVENUES.filter((revenue) => revenue.date === null)
		.map((revenue) => ({ ...revenue, overdue: (revenue.expected ?? "") < TODAY }))
		.sort((a, b) => (a.expected ?? "").localeCompare(b.expected ?? ""));
}

/** Entries that still have a balance, oldest first. */
export function openEntries(): { key: string; open: number }[] {
	return ENTRIES.map((entry) => ({
		key: entry.key,
		date: entry.date,
		...settle(entry),
	}))
		.filter((entry) => entry.open > 0)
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
	commission: number[];
	material: number[];
	transfers: number[];
	/** Only the groups with movement, by name. */
	groups: Record<string, CashFlowGroupModel>;
	outflows: number[];
	balance: number[];
	cumulative: number[];
	unpaid: number[];
	tax: number[];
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
	const commission = summaries.map((month) => month.commission);
	const material = summaries.map((month) => month.material);
	const transfers = months.map((_, at) => (commission[at] ?? 0) + (material[at] ?? 0));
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
		commission,
		material,
		transfers,
		groups,
		outflows,
		balance,
		cumulative,
		unpaid,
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
	entries: number;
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

function addEntry(summary: MonthSummary, entry: ModelEntry): void {
	const settled = settle(entry);
	summary.entries += 1;
	summary.value += entry.amount;
	summary.open += settled.open;
	summary.overpaid += settled.overpaid;
	summary.material += entry.material;
	if (entry.material === 0) return;
	// Material goes whole to the entry's current partner, in the entry's month.
	const line = lineOf(summary, currentTerms(entry).partner ?? "none");
	line.material += entry.material;
	line.total += entry.material;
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
 * The monthly summary: entries by their date, money by the receipt's date,
 * revenue and tax by the invoice's.
 */
export function monthSummary(month: string): MonthSummary {
	const summary: MonthSummary = {
		month,
		entries: 0,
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
	for (const entry of ENTRIES) {
		if (entry.date.startsWith(month)) addEntry(summary, entry);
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
	"entries",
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
		entries: 0,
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
	 * Some month received more than an entry's amount: the table then has a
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
	/** The key of the entry or of the other revenue. */
	key: string;
	receivedOn: string;
	amount: number;
	commissionBps: number;
	commission: number;
}

export interface PartnerReport {
	commissions: CommissionLine[];
	materials: { entry: string; amount: number }[];
	commissionTotal: number;
	materialTotal: number;
	total: number;
}

/** A partner's statement of a month: receipts frozen with her, material of her entries. */
export function partnerReport(partner: PartnerKey, month: string): PartnerReport {
	const commissions: CommissionLine[] = [];
	const materials: { entry: string; amount: number }[] = [];
	const paid = [
		...ENTRIES.flatMap((entry) =>
			entry.receipts.map((receipt) => ({ ...receipt, key: entry.key })),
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
	for (const entry of ENTRIES) {
		const hers = currentTerms(entry).partner === partner;
		if (hers && entry.material > 0 && entry.date.startsWith(month)) {
			materials.push({ entry: entry.key, amount: entry.material });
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
	const visits = ENTRIES.filter(
		(entry) => entry.patient === patient && entry.date <= TODAY,
	).map((entry) => entry.date);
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

/** What came in in a month, from entries and from other revenue. */
export function receivedBySource(month: string): Record<"entry" | "other", SourceLine> {
	const lineFor = (receipts: ModelReceipt[]): SourceLine => {
		const ofMonth = receipts.filter((receipt) => receipt.date.startsWith(month));
		return {
			receipts: ofMonth.length,
			received: sum(ofMonth.map((receipt) => receipt.amount)),
		};
	};
	return {
		entry: lineFor(ENTRIES.flatMap((entry) => entry.receipts)),
		other: lineFor(arrivedRevenues()),
	};
}

/** Value of the month's entries per procedure label: `{ Limpeza: { entries, billed } }`. */
export function valueByProcedure(
	month: string,
): Record<string, { entries: number; billed: number }> {
	const lines: Record<string, { entries: number; billed: number }> = {};
	for (const entry of ENTRIES) {
		if (!entry.date.startsWith(month)) continue;
		const label = entry.procedure ?? "Sem procedimento";
		const line = lines[label] ?? { entries: 0, billed: 0 };
		lines[label] = { entries: line.entries + 1, billed: line.billed + entry.amount };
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
