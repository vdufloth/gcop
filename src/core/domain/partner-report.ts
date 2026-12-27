import { type IsoDate, isInMonth, type YearMonth } from "./dates.ts";
import type { Entry, ReceiptTerms } from "./entry.ts";
import type { BasisPoints, Cents } from "./money.ts";
import { commissionOf, hasMaterial } from "./transfers.ts";

export interface ReportReceipt {
	receiptId: string;
	date: IsoDate;
	amountCents: Cents;
	/** The entry it pays; null for other revenue. */
	entry: Pick<Entry, "id" | "date"> | null;
	/** Frozen on the receipt: the partner and the rate of when it was registered. */
	terms: ReceiptTerms;
}

export type ReportEntry = Pick<Entry, "id" | "date" | "partnerId" | "materialCents">;

export interface CommissionLine {
	receiptId: string;
	/** Null for other revenue, which has no entry. */
	entryId: string | null;
	receiptDate: IsoDate;
	entryDate: IsoDate | null;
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

function commissionLineOf(receipt: ReportReceipt): CommissionLine {
	return {
		receiptId: receipt.receiptId,
		entryId: receipt.entry?.id ?? null,
		receiptDate: receipt.date,
		entryDate: receipt.entry?.date ?? null,
		receivedCents: receipt.amountCents,
		commissionRateBps: receipt.terms.commissionRateBps,
		commissionCents: commissionOf(receipt),
	};
}

/** One line per receipt of the month frozen with the partner, oldest first. */
function commissionLines(
	partnerId: string,
	month: YearMonth,
	receipts: Iterable<ReportReceipt>,
): CommissionLine[] {
	const lines: CommissionLine[] = [];
	for (const receipt of receipts) {
		if (receipt.terms.partnerId !== partnerId) continue;
		if (isInMonth(receipt.date, month)) lines.push(commissionLineOf(receipt));
	}
	return lines.sort((a, b) => a.receiptDate.localeCompare(b.receiptDate));
}

/** One line per entry of the month with material whose partner is this one, oldest first. */
function materialLines(
	partnerId: string,
	month: YearMonth,
	entries: Iterable<ReportEntry>,
): MaterialLine[] {
	const lines: MaterialLine[] = [];
	for (const entry of entries) {
		if (entry.partnerId !== partnerId || !hasMaterial(entry)) continue;
		if (!isInMonth(entry.date, month)) continue;
		lines.push({
			entryId: entry.id,
			entryDate: entry.date,
			materialCents: entry.materialCents,
		});
	}
	return lines.sort((a, b) => a.entryDate.localeCompare(b.entryDate));
}

/**
 * Commission statement for one partner and month: commissions follow the
 * receipt date and the partner frozen on each receipt (changing the entry's
 * partner later does not move past receipts); material follows the entry date
 * and the entry's current partner. The lines use the same commission and
 * material rules as `partnerTransfers` (`transfers.ts`), so the totals here
 * are that partner's line there.
 */
export function partnerReport(input: {
	partnerId: string;
	month: YearMonth;
	receipts: Iterable<ReportReceipt>;
	entries: Iterable<ReportEntry>;
}): PartnerReport {
	const { partnerId, month } = input;
	const commissions = commissionLines(partnerId, month, input.receipts);
	const materials = materialLines(partnerId, month, input.entries);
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
