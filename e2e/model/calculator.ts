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
	FIXED_COSTS,
	FOLLOW_UP_ALERT_DAYS,
	FOLLOW_UPS,
	type ModelEntry,
	type ModelFixedCost,
	type ModelFollowUp,
	type ModelReceipt,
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

/** Tax, commission and profit of one receipt, from the terms it froze. */
export function receiptBreakdown(receipt: ModelReceipt): {
	tax: number;
	commission: number;
	profit: number;
} {
	const tax = receipt.terms.invoice ? share(receipt.amount, TAX_RATE_BPS) : 0;
	const commission = share(receipt.amount, receipt.terms.commissionBps);
	return { tax, commission, profit: receipt.amount - tax - commission };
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

export function fixedCostCell(
	cost: ModelFixedCost,
	month: string,
): { amount: number; source: "override" | "default" | "none" } {
	const typed = cost.typed[month];
	if (typed !== undefined) return { amount: typed, source: "override" };
	const inPeriod = month >= cost.from && (cost.until === null || month <= cost.until);
	if (cost.standard === null || !inPeriod) return { amount: 0, source: "none" };
	return { amount: cost.standard, source: "default" };
}

export interface FixedCostLine {
	key: string;
	description: string;
	amount: number;
	source: "override" | "default";
}

/** The items that count in a month. */
export function fixedCostLines(month: string): FixedCostLine[] {
	const lines: FixedCostLine[] = [];
	for (const cost of FIXED_COSTS) {
		const cell = fixedCostCell(cost, month);
		if (cell.source === "none") continue;
		const { key, description } = cost;
		lines.push({ key, description, amount: cell.amount, source: cell.source });
	}
	return lines;
}

export function fixedCostsOf(month: string): number {
	return sum(fixedCostLines(month).map((line) => line.amount));
}

export function monthsOf(year: number): string[] {
	return Array.from(
		{ length: 12 },
		(_, index) => `${year}-${String(index + 1).padStart(2, "0")}`,
	);
}

/** Whether a fixed cost counts (or has a typed amount) in any month of the year. */
export function fixedCostInYear(cost: ModelFixedCost, year: number): boolean {
	return monthsOf(year).some((month) => fixedCostCell(cost, month).source !== "none");
}

export interface TransferLine {
	commission: number;
	material: number;
	total: number;
}

export interface MonthSummary {
	month: string;
	entries: number;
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
	profitBeforeFixedCosts: number;
	fixedCosts: number;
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
	summary.revenue += entry.amount;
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
	const { tax, commission } = receiptBreakdown(receipt);
	summary.received += receipt.amount;
	summary.tax += tax;
	summary.commission += commission;
	if (receipt.terms.partner === null) return;
	const line = lineOf(summary, receipt.terms.partner);
	line.commission += commission;
	line.total += commission;
}

/** The monthly summary: entries by their date, money by the receipt's date. */
export function monthSummary(month: string): MonthSummary {
	const summary: MonthSummary = {
		month,
		entries: 0,
		revenue: 0,
		open: 0,
		overpaid: 0,
		material: 0,
		received: 0,
		tax: 0,
		commission: 0,
		transfers: {},
		transferTotal: 0,
		profitBeforeFixedCosts: 0,
		fixedCosts: fixedCostsOf(month),
		netProfit: 0,
		forecast: month > CURRENT_MONTH,
	};
	for (const entry of ENTRIES) {
		if (entry.date.startsWith(month)) addEntry(summary, entry);
		for (const receipt of entry.receipts) {
			if (receipt.date.startsWith(month)) addReceipt(summary, receipt);
		}
	}
	summary.transferTotal = summary.commission + summary.material;
	summary.profitBeforeFixedCosts =
		summary.received - summary.tax - summary.commission - summary.material;
	summary.netProfit = summary.profitBeforeFixedCosts - summary.fixedCosts;
	return summary;
}

export type YearTotals = Omit<MonthSummary, "month" | "forecast" | "transfers"> & {
	transfers: Partial<Record<TransferKey, number>>;
};

const SUMMED: (keyof YearTotals & keyof MonthSummary)[] = [
	"entries",
	"revenue",
	"open",
	"overpaid",
	"material",
	"received",
	"tax",
	"commission",
	"transferTotal",
	"profitBeforeFixedCosts",
	"fixedCosts",
	"netProfit",
];

function emptyTotals(): YearTotals {
	return {
		entries: 0,
		revenue: 0,
		open: 0,
		overpaid: 0,
		material: 0,
		received: 0,
		tax: 0,
		commission: 0,
		transfers: {},
		transferTotal: 0,
		profitBeforeFixedCosts: 0,
		fixedCosts: 0,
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
	entry: string;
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
	for (const entry of ENTRIES) {
		for (const receipt of entry.receipts) {
			if (receipt.terms.partner !== partner || !receipt.date.startsWith(month))
				continue;
			commissions.push({
				entry: entry.key,
				receivedOn: receipt.date,
				amount: receipt.amount,
				commissionBps: receipt.terms.commissionBps,
				commission: receiptBreakdown(receipt).commission,
			});
		}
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
		(entry) =>
			entry.kind === "appointment" && entry.patient === patient && entry.date <= TODAY,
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

export interface KindLine {
	entries: number;
	billed: number;
	received: number;
}

/** Billed by the entry's date and received by the receipt's date, per kind of entry. */
export function revenueByKind(month: string): Record<ModelEntry["kind"], KindLine> {
	const kinds: Record<ModelEntry["kind"], KindLine> = {
		appointment: { entries: 0, billed: 0, received: 0 },
		contract: { entries: 0, billed: 0, received: 0 },
	};
	for (const entry of ENTRIES) {
		const line = kinds[entry.kind];
		if (entry.date.startsWith(month)) {
			line.entries += 1;
			line.billed += entry.amount;
		}
		const paid = entry.receipts.filter((receipt) => receipt.date.startsWith(month));
		line.received += sum(paid.map((receipt) => receipt.amount));
	}
	return kinds;
}

/** How the month detail names the entries of a kind that have no procedure. */
const WITHOUT_PROCEDURE: Record<ModelEntry["kind"], string> = {
	appointment: "Atendimentos sem procedimento",
	contract: "Contratos e outras receitas sem procedimento",
};

/** Revenue of the month's entries per procedure label: `{ Limpeza: { entries, billed } }`. */
export function revenueByProcedure(
	month: string,
): Record<string, { entries: number; billed: number }> {
	const lines: Record<string, { entries: number; billed: number }> = {};
	for (const entry of ENTRIES) {
		if (!entry.date.startsWith(month)) continue;
		const label = entry.procedure ?? WITHOUT_PROCEDURE[entry.kind];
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
	for (const receipt of ENTRIES.flatMap((entry) => entry.receipts)) {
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
