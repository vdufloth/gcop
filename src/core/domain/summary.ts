import { type IsoDate, isInMonth, type YearMonth } from "./dates.ts";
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
	let receiptProfitCents = 0;
	for (const receipt of input.receipts) {
		if (!isInMonth(receipt.date, month)) continue;
		const breakdown = receiptBreakdown(receipt.terms, receipt.amountCents);
		receivedCents += receipt.amountCents;
		taxCents += breakdown.taxCents;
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
		partners: [...partners.values()],
		transferTotalCents,
		profitBeforeFixedCostsCents,
		fixedCostsCents,
		netProfitCents: profitBeforeFixedCostsCents - fixedCostsCents,
	};
}
