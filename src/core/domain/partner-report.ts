import { type IsoDate, isInMonth, type YearMonth } from "./dates.ts";
import { type Entry, type ReceiptTerms, receiptBreakdown } from "./entry.ts";
import type { BasisPoints, Cents } from "./money.ts";

export interface ReportReceipt {
	receiptId: string;
	date: IsoDate;
	amountCents: Cents;
	entry: Pick<Entry, "id" | "date">;
	/** Frozen on the receipt: the partner and the rate of when it was registered. */
	terms: ReceiptTerms;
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
 * receipt date and the partner frozen on each receipt (changing the entry's
 * partner later does not move past receipts); material follows the entry date
 * and the entry's current partner.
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
		if (receipt.terms.partnerId !== partnerId) continue;
		if (!isInMonth(receipt.date, month)) continue;
		commissions.push({
			receiptId: receipt.receiptId,
			entryId: receipt.entry.id,
			receiptDate: receipt.date,
			entryDate: receipt.entry.date,
			receivedCents: receipt.amountCents,
			commissionRateBps: receipt.terms.commissionRateBps,
			commissionCents: receiptBreakdown(receipt.terms, receipt.amountCents)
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

type MonthMovement = Pick<
	Parameters<typeof partnerReport>[0],
	"month" | "receipts" | "entries"
>;

/**
 * Ids of the partners that have something in a month's report: a receipt
 * frozen with them, or material on one of their entries. In first-seen order.
 *
 * Example: `partnersWithMovement({ month: "2027-03", receipts, entries })` → `["p1"]`.
 */
export function partnersWithMovement(input: MonthMovement): string[] {
	const found = new Set<string>();
	for (const receipt of input.receipts) {
		if (receipt.terms.partnerId === null) continue;
		if (isInMonth(receipt.date, input.month)) found.add(receipt.terms.partnerId);
	}
	for (const entry of input.entries) {
		if (entry.partnerId === null || entry.materialCents === 0) continue;
		if (isInMonth(entry.date, input.month)) found.add(entry.partnerId);
	}
	return [...found];
}

/**
 * A person's name reduced to initials, for the report sent without patient
 * names. Every word counts, so the result still tells siblings apart.
 *
 * Example: `nameInitials("Paciente de Teste")` → `"P. D. T."`.
 */
export function nameInitials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) return "—";
	return words
		.map((word) => `${firstLetter(word).toLocaleUpperCase("pt-BR")}.`)
		.join(" ");
}

/** The first letter of a word as a reader sees it (accents and emoji stay whole). */
function firstLetter(word: string): string {
	return Array.from(word)[0] ?? "";
}
