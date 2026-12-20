import { type IsoDate, isInMonth, monthOf, type YearMonth } from "./dates.ts";
import {
	type Entry,
	type ReceiptTerms,
	receiptBreakdown,
	settlement,
} from "./entry.ts";
import type { Cents } from "./money.ts";
import {
	type PartnerTransfer,
	partnerTransfers,
	sumTransfers,
	transferLine,
	transferTotal,
} from "./transfers.ts";

export type { PartnerTransfer } from "./transfers.ts";

/** An entry as far as a statement needs it. */
export interface SummaryEntry
	extends Pick<Entry, "date" | "amountCents" | "materialCents" | "partnerId"> {
	/** Everything received for this entry so far, in any month. */
	receivedCents: Cents;
}

export interface SummaryReceipt {
	date: IsoDate;
	amountCents: Cents;
	/** Frozen on the receipt when it was registered; never the entry's current terms. */
	terms: ReceiptTerms;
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
	/** One line per partner with movement, plus the line without partner (`partnerTransfers`). */
	partners: PartnerTransfer[];
	/** Sum of `partners`: always `commissionCents + materialCents`. */
	transferTotalCents: Cents;
	profitBeforeFixedCostsCents: Cents;
	fixedCostsCents: Cents;
	netProfitCents: Cents;
}

type Billed = Pick<
	MonthlySummary,
	"revenueCents" | "openCents" | "overpaidCents" | "entryCount" | "materialCents"
>;

/** What follows the entry date: billed, balances, count and material. */
function billedIn(month: YearMonth, entries: Iterable<SummaryEntry>): Billed {
	const billed: Billed = {
		revenueCents: 0,
		openCents: 0,
		overpaidCents: 0,
		entryCount: 0,
		materialCents: 0,
	};
	for (const entry of entries) {
		if (!isInMonth(entry.date, month)) continue;
		const settled = settlement(entry.amountCents, entry.receivedCents);
		billed.revenueCents += entry.amountCents;
		billed.openCents += settled.openCents;
		billed.overpaidCents += settled.overpaidCents;
		billed.entryCount += 1;
		billed.materialCents += entry.materialCents;
	}
	return billed;
}

interface Cash {
	receivedCents: Cents;
	taxCents: Cents;
	commissionCents: Cents;
	profitCents: Cents;
}

/** What follows the receipt date, with the terms frozen on each receipt. */
function cashIn(month: YearMonth, receipts: Iterable<SummaryReceipt>): Cash {
	const cash: Cash = {
		receivedCents: 0,
		taxCents: 0,
		commissionCents: 0,
		profitCents: 0,
	};
	for (const receipt of receipts) {
		if (!isInMonth(receipt.date, month)) continue;
		const breakdown = receiptBreakdown(receipt.terms, receipt.amountCents);
		cash.receivedCents += receipt.amountCents;
		cash.taxCents += breakdown.taxCents;
		cash.commissionCents += breakdown.commissionCents;
		cash.profitCents += breakdown.profitCents;
	}
	return cash;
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
	const entries = [...input.entries];
	const receipts = [...input.receipts];
	const billed = billedIn(month, entries);
	const { profitCents, ...cash } = cashIn(month, receipts);
	const partners = partnerTransfers({ month, entries, receipts });
	const profitBeforeFixedCostsCents = profitCents - billed.materialCents;
	return {
		month,
		...billed,
		nettedOpenCents: billed.openCents - billed.overpaidCents,
		...cash,
		partners,
		transferTotalCents: transferTotal(partners),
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

/**
 * Adds monthly statements column by column, partners included: the total row
 * of a year is exactly the sum of the rows above it.
 *
 * Example: `sumSummaries(months).netProfitCents` → the year's net profit.
 */
export function sumSummaries(months: Iterable<MonthlySummary>): SummaryTotals {
	const rows = [...months];
	const totals = Object.fromEntries(
		SUMMED_COLUMNS.map((column) => [column, 0]),
	) as Record<(typeof SUMMED_COLUMNS)[number], number>;
	for (const month of rows) {
		for (const column of SUMMED_COLUMNS) totals[column] += month[column];
	}
	return { ...totals, partners: sumTransfers(rows.map((month) => month.partners)) };
}

/**
 * What one partner is owed in a statement (`null`: the line without partner);
 * 0 when the partner is not in it.
 *
 * Example: `transferOf(march, partnerId)` → `13_000`.
 */
export function transferOf(
	summary: Pick<MonthlySummary, "partners">,
	partnerId: string | null,
): Cents {
	return transferLine(summary.partners, partnerId).transferCents;
}

/**
 * Whether a month is still ahead of the clinic's current one: its figures are
 * a forecast (fixed costs already count there), not a result.
 *
 * Example: `isForecastMonth("2027-04", "2027-03")` → `true`.
 */
export function isForecastMonth(month: YearMonth, currentMonth: YearMonth): boolean {
	return month > currentMonth;
}

/**
 * The totals of a year as far as it has happened: the sum of the months up to
 * the clinic's current one. A past year adds all twelve; a year wholly ahead
 * has no realized total (`null`), only forecasts.
 *
 * Example: in March 2027, `realizedTotals(months2027, "2027-03")` adds January
 * to March; `realizedTotals(months2028, "2027-03")` → `null`.
 */
export function realizedTotals(
	months: readonly MonthlySummary[],
	currentMonth: YearMonth,
): SummaryTotals | null {
	const realized = months.filter((each) => !isForecastMonth(each.month, currentMonth));
	return realized.length === 0 ? null : sumSummaries(realized);
}
