import { type IsoDate, isInMonth, type YearMonth } from "./dates.ts";
import { type Entry, receiptBreakdown } from "./entry.ts";
import type { Cents } from "./money.ts";

export interface SummaryEntry extends Entry {
	/** Everything received for this entry so far, in any month. */
	receivedCents: Cents;
}

export interface SummaryReceipt {
	date: IsoDate;
	amountCents: Cents;
	entry: Pick<Entry, "partnerId" | "hasInvoice" | "taxRateBps" | "commissionRateBps">;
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
	openCents: Cents;
	entryCount: number;
	materialCents: Cents;
	/** By receipt date (cash basis). */
	receivedCents: Cents;
	taxCents: Cents;
	partners: PartnerTransfer[];
	transferTotalCents: Cents;
	profitBeforeFixedCostsCents: Cents;
	fixedCostsCents: Cents;
	netProfitCents: Cents;
}

/**
 * Monthly statement. Revenue, open balance, entry count and material follow
 * the entry date; received, tax, commission and profit follow the receipt
 * date. The inputs may contain other months; they are filtered here.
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
	let entryCount = 0;
	let materialCents = 0;
	for (const entry of input.entries) {
		if (!isInMonth(entry.date, month)) continue;
		revenueCents += entry.amountCents;
		openCents += entry.amountCents - entry.receivedCents;
		entryCount += 1;
		materialCents += entry.materialCents;
		if (entry.partnerId !== null && entry.materialCents !== 0) {
			partner(entry.partnerId).materialCents += entry.materialCents;
		}
	}

	let receivedCents = 0;
	let taxCents = 0;
	let receiptProfitCents = 0;
	for (const receipt of input.receipts) {
		if (!isInMonth(receipt.date, month)) continue;
		const breakdown = receiptBreakdown(receipt.entry, receipt.amountCents);
		receivedCents += receipt.amountCents;
		taxCents += breakdown.taxCents;
		receiptProfitCents += breakdown.profitCents;
		if (receipt.entry.partnerId !== null && breakdown.commissionCents !== 0) {
			partner(receipt.entry.partnerId).commissionCents += breakdown.commissionCents;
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
		entryCount,
		materialCents,
		receivedCents,
		taxCents,
		partners: [...partners.values()],
		transferTotalCents,
		profitBeforeFixedCostsCents,
		fixedCostsCents,
		netProfitCents: profitBeforeFixedCostsCents - fixedCostsCents,
	};
}
