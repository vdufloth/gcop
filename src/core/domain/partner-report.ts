import { type IsoDate, isInMonth, type YearMonth } from "./dates.ts";
import { type Entry, receiptBreakdown } from "./entry.ts";
import type { BasisPoints, Cents } from "./money.ts";

export interface ReportReceipt {
	receiptId: string;
	date: IsoDate;
	amountCents: Cents;
	entry: Pick<
		Entry,
		"id" | "date" | "partnerId" | "hasInvoice" | "taxRateBps" | "commissionRateBps"
	>;
}

export interface CommissionLine {
	receiptId: string;
	entryId: string;
	receiptDate: IsoDate;
	entryDate: IsoDate;
	receivedCents: Cents;
	commissionRateBps: BasisPoints;
	commissionCents: Cents;
}

export interface MaterialLine {
	entryId: string;
	entryDate: IsoDate;
	materialCents: Cents;
}

export interface PartnerReport {
	partnerId: string;
	month: YearMonth;
	commissions: CommissionLine[];
	materials: MaterialLine[];
	commissionTotalCents: Cents;
	materialTotalCents: Cents;
	totalCents: Cents;
}

/**
 * Commission statement for one partner and month: commissions follow the
 * receipt date, material follows the entry date.
 */
export function partnerReport(input: {
	partnerId: string;
	month: YearMonth;
	receipts: Iterable<ReportReceipt>;
	entries: Iterable<Pick<Entry, "id" | "date" | "partnerId" | "materialCents">>;
}): PartnerReport {
	const { partnerId, month } = input;

	const commissions: CommissionLine[] = [];
	for (const receipt of input.receipts) {
		if (receipt.entry.partnerId !== partnerId) continue;
		if (!isInMonth(receipt.date, month)) continue;
		commissions.push({
			receiptId: receipt.receiptId,
			entryId: receipt.entry.id,
			receiptDate: receipt.date,
			entryDate: receipt.entry.date,
			receivedCents: receipt.amountCents,
			commissionRateBps: receipt.entry.commissionRateBps,
			commissionCents: receiptBreakdown(receipt.entry, receipt.amountCents)
				.commissionCents,
		});
	}
	commissions.sort((a, b) => a.receiptDate.localeCompare(b.receiptDate));

	const materials: MaterialLine[] = [];
	for (const entry of input.entries) {
		if (entry.partnerId !== partnerId || entry.materialCents === 0) continue;
		if (!isInMonth(entry.date, month)) continue;
		materials.push({
			entryId: entry.id,
			entryDate: entry.date,
			materialCents: entry.materialCents,
		});
	}
	materials.sort((a, b) => a.entryDate.localeCompare(b.entryDate));

	const commissionTotalCents = commissions.reduce(
		(total, line) => total + line.commissionCents,
		0,
	);
	const materialTotalCents = materials.reduce(
		(total, line) => total + line.materialCents,
		0,
	);
	return {
		partnerId,
		month,
		commissions,
		materials,
		commissionTotalCents,
		materialTotalCents,
		totalCents: commissionTotalCents + materialTotalCents,
	};
}
