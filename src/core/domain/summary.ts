import { type IsoDate, isInMonth, monthOf, type YearMonth } from "./dates.ts";
import {
	type Entry,
	type ReceiptTerms,
	receiptBreakdown,
	settlement,
} from "./entry.ts";
import type { Cents } from "./money.ts";

export interface SummaryEntry extends Entry {
	/** Everything received for this entry so far, in any month. */
	receivedCents: Cents;
}

export interface SummaryReceipt {
	date: IsoDate;
	amountCents: Cents;
	/** Frozen on the receipt when it was registered; never the entry's current terms. */
	terms: ReceiptTerms;
}

export interface PartnerTransfer {
	partnerId: string;
	commissionCents: Cents;
	materialCents: Cents;
	transferCents: Cents;
}

export interface MonthlySummary {
	month: YearMonth;
	/** By entry date. */
	revenueCents: Cents;
	/** Sum of the balances still to receive; overpaid entries count as zero. */
	openCents: Cents;
	/** Sum of what was received beyond the amount of overpaid entries. */
	overpaidCents: Cents;
	/**
	 * Billed minus received with overpayments subtracted (`openCents -
	 * overpaidCents`): the spreadsheet's "em aberto", kept for the 2026 parity
	 * check (docs/ai/importacao-2026.md). Screens show `openCents`.
	 */
	nettedOpenCents: Cents;
	entryCount: number;
	materialCents: Cents;
	/** By receipt date (cash basis). */
	receivedCents: Cents;
	taxCents: Cents;
	/** Commissions of the month's receipts, whoever the partner is. */
	commissionCents: Cents;
	partners: PartnerTransfer[];
	transferTotalCents: Cents;
	profitBeforeFixedCostsCents: Cents;
	fixedCostsCents: Cents;
	netProfitCents: Cents;
}

/**
 * Monthly statement. Revenue, open balance, entry count and material follow
 * the entry date; received, tax, commission and profit follow the receipt
 * date and the terms frozen on each receipt. The inputs may contain other months; they are filtered here.
 */
export function monthlySummary(input: {
	month: YearMonth;
	entries: Iterable<SummaryEntry>;
	receipts: Iterable<SummaryReceipt>;
	fixedCostsCents: Cents;
}): MonthlySummary {
	const { month, fixedCostsCents } = input;
	const partners = new Map<string, PartnerTransfer>();
	const partner = (partnerId: string): PartnerTransfer => {
		let row = partners.get(partnerId);
		if (!row) {
			row = { partnerId, commissionCents: 0, materialCents: 0, transferCents: 0 };
			partners.set(partnerId, row);
		}
		return row;
	};

	let revenueCents = 0;
	let openCents = 0;
	let overpaidCents = 0;
	let entryCount = 0;
	let materialCents = 0;
	for (const entry of input.entries) {
		if (!isInMonth(entry.date, month)) continue;
		revenueCents += entry.amountCents;
		const settled = settlement(entry.amountCents, entry.receivedCents);
		openCents += settled.openCents;
		overpaidCents += settled.overpaidCents;
		entryCount += 1;
		materialCents += entry.materialCents;
		if (entry.partnerId !== null && entry.materialCents !== 0) {
			partner(entry.partnerId).materialCents += entry.materialCents;
		}
	}

	let receivedCents = 0;
	let taxCents = 0;
	let commissionCents = 0;
	let receiptProfitCents = 0;
	for (const receipt of input.receipts) {
		if (!isInMonth(receipt.date, month)) continue;
		const breakdown = receiptBreakdown(receipt.terms, receipt.amountCents);
		receivedCents += receipt.amountCents;
		taxCents += breakdown.taxCents;
		commissionCents += breakdown.commissionCents;
		receiptProfitCents += breakdown.profitCents;
		if (receipt.terms.partnerId !== null && breakdown.commissionCents !== 0) {
			partner(receipt.terms.partnerId).commissionCents += breakdown.commissionCents;
		}
	}

	let transferTotalCents = 0;
	for (const row of partners.values()) {
		row.transferCents = row.commissionCents + row.materialCents;
		transferTotalCents += row.transferCents;
	}

	const profitBeforeFixedCostsCents = receiptProfitCents - materialCents;
	return {
		month,
		revenueCents,
		openCents,
		overpaidCents,
		nettedOpenCents: openCents - overpaidCents,
		entryCount,
		materialCents,
		receivedCents,
		taxCents,
		commissionCents,
		partners: [...partners.values()],
		transferTotalCents,
		profitBeforeFixedCostsCents,
		fixedCostsCents,
		netProfitCents: profitBeforeFixedCostsCents - fixedCostsCents,
	};
}

function groupByMonth<T extends { date: IsoDate }>(
	rows: Iterable<T>,
): Map<YearMonth, T[]> {
	const byMonth = new Map<YearMonth, T[]>();
	for (const row of rows) {
		const month = monthOf(row.date);
		const bucket = byMonth.get(month);
		if (bucket) bucket.push(row);
		else byMonth.set(month, [row]);
	}
	return byMonth;
}

/**
 * The statement of each of `months`, reading every entry and receipt once
 * (they are grouped by month first, not filtered again for each month).
 *
 * Example: `monthlySummaries({ months: monthsOfYear(2027), entries, receipts,
 * fixedCostsOf: (month) => totalFixedCosts(costs, month) })` → twelve summaries.
 */
export function monthlySummaries(input: {
	months: readonly YearMonth[];
	entries: Iterable<SummaryEntry>;
	receipts: Iterable<SummaryReceipt>;
	fixedCostsOf: (month: YearMonth) => Cents;
}): MonthlySummary[] {
	const entries = groupByMonth(input.entries);
	const receipts = groupByMonth(input.receipts);
	return input.months.map((month) =>
		monthlySummary({
			month,
			entries: entries.get(month) ?? [],
			receipts: receipts.get(month) ?? [],
			fixedCostsCents: input.fixedCostsOf(month),
		}),
	);
}

/** The columns of a statement added over several months (the year's total row). */
export type SummaryTotals = Omit<MonthlySummary, "month">;

const SUMMED_COLUMNS = [
	"revenueCents",
	"openCents",
	"overpaidCents",
	"nettedOpenCents",
	"entryCount",
	"materialCents",
	"receivedCents",
	"taxCents",
	"commissionCents",
	"transferTotalCents",
	"profitBeforeFixedCostsCents",
	"fixedCostsCents",
	"netProfitCents",
] as const satisfies readonly (keyof SummaryTotals)[];

function addTransfers(total: Map<string, PartnerTransfer>, row: PartnerTransfer): void {
	const sum = total.get(row.partnerId) ?? {
		partnerId: row.partnerId,
		commissionCents: 0,
		materialCents: 0,
		transferCents: 0,
	};
	sum.commissionCents += row.commissionCents;
	sum.materialCents += row.materialCents;
	sum.transferCents += row.transferCents;
	total.set(row.partnerId, sum);
}

/**
 * Adds monthly statements column by column, partners included: the total row
 * of a year is exactly the sum of the rows above it.
 *
 * Example: `sumSummaries(months).netProfitCents` → the year's net profit.
 */
export function sumSummaries(months: Iterable<MonthlySummary>): SummaryTotals {
	const partners = new Map<string, PartnerTransfer>();
	const totals = Object.fromEntries(
		SUMMED_COLUMNS.map((column) => [column, 0]),
	) as Record<(typeof SUMMED_COLUMNS)[number], number>;
	for (const month of months) {
		for (const column of SUMMED_COLUMNS) totals[column] += month[column];
		for (const row of month.partners) addTransfers(partners, row);
	}
	return { ...totals, partners: [...partners.values()] };
}

/**
 * What one partner is owed in a statement; 0 when the partner is not in it.
 *
 * Example: `transferOf(march, partnerId)` → `13_000`.
 */
export function transferOf(
	summary: Pick<MonthlySummary, "partners">,
	partnerId: string,
): Cents {
	const row = summary.partners.find((partner) => partner.partnerId === partnerId);
	return row?.transferCents ?? 0;
}
