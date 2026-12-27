import type { Appointment, ReceiptTerms } from "./appointment.ts";
import { type IsoDate, isInMonth, type YearMonth } from "./dates.ts";
import type { BasisPoints, Cents } from "./money.ts";
import { commissionOf, hasMaterial } from "./transfers.ts";

export interface ReportReceipt {
	receiptId: string;
	date: IsoDate;
	amountCents: Cents;
	/** The appointment it pays; null for other revenue. */
	appointment: Pick<Appointment, "id" | "date"> | null;
	/** Frozen on the receipt: the partner and the rate of when it was registered. */
	terms: ReceiptTerms;
}

export type ReportAppointment = Pick<
	Appointment,
	"id" | "date" | "partnerId" | "materialCents"
>;

export interface CommissionLine {
	receiptId: string;
	/** Null for other revenue, which has no appointment. */
	appointmentId: string | null;
	receiptDate: IsoDate;
	appointmentDate: IsoDate | null;
	receivedCents: Cents;
	commissionRateBps: BasisPoints;
	commissionCents: Cents;
}

export interface MaterialLine {
	appointmentId: string;
	appointmentDate: IsoDate;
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
		appointmentId: receipt.appointment?.id ?? null,
		receiptDate: receipt.date,
		appointmentDate: receipt.appointment?.date ?? null,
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

/** One line per appointment of the month with material whose partner is this one, oldest first. */
function materialLines(
	partnerId: string,
	month: YearMonth,
	appointments: Iterable<ReportAppointment>,
): MaterialLine[] {
	const lines: MaterialLine[] = [];
	for (const appointment of appointments) {
		if (appointment.partnerId !== partnerId || !hasMaterial(appointment)) continue;
		if (!isInMonth(appointment.date, month)) continue;
		lines.push({
			appointmentId: appointment.id,
			appointmentDate: appointment.date,
			materialCents: appointment.materialCents,
		});
	}
	return lines.sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
}

/**
 * Commission statement for one partner and month: commissions follow the
 * receipt date and the partner frozen on each receipt (changing the appointment's
 * partner later does not move past receipts); material follows the appointment date
 * and the appointment's current partner. The lines use the same commission and
 * material rules as `partnerTransfers` (`transfers.ts`), so the totals here
 * are that partner's line there.
 */
export function partnerReport(input: {
	partnerId: string;
	month: YearMonth;
	receipts: Iterable<ReportReceipt>;
	appointments: Iterable<ReportAppointment>;
}): PartnerReport {
	const { partnerId, month } = input;
	const commissions = commissionLines(partnerId, month, input.receipts);
	const materials = materialLines(partnerId, month, input.appointments);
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
