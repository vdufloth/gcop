import { type ReceiptTerms, receiptCommissionCents } from "./appointment.ts";
import { type IsoDate, isInMonth, type YearMonth } from "./dates.ts";
import type { Cents } from "./money.ts";

/*
 * What the clinic owes each partner ("repasse"). The monthly summary, the
 * month statement, the yearly table and the partner report all read it from
 * here, so the same month can never show two different figures.
 */

/** A receipt as far as a transfer needs it: the terms are the ones frozen on it. */
export interface TransferReceipt {
	date: IsoDate;
	amountCents: Cents;
	terms: ReceiptTerms;
}

/** An appointment as far as a transfer needs it: material goes to its current partner. */
export interface TransferAppointment {
	date: IsoDate;
	partnerId: string | null;
	materialCents: Cents;
}

/**
 * What one partner is owed. `partnerId: null` is the line "sem parceiro":
 * material of appointments without a partner, which is deducted from the profit but
 * belongs in nobody's report.
 */
export interface PartnerTransfer {
	partnerId: string | null;
	commissionCents: Cents;
	materialCents: Cents;
	/** Commission plus material. */
	transferCents: Cents;
}

/**
 * The commission of a receipt, at the rate frozen on it, rounded to the cent.
 *
 * Example: 200,00 received at 40% → `8000`.
 */
export function commissionOf(
	receipt: Pick<TransferReceipt, "amountCents" | "terms">,
): Cents {
	return receiptCommissionCents(receipt.terms, receipt.amountCents);
}

/** Whether an appointment has material to pass on. */
export function hasMaterial(
	appointment: Pick<TransferAppointment, "materialCents">,
): boolean {
	return appointment.materialCents !== 0;
}

function emptyTransfer(partnerId: string | null): PartnerTransfer {
	return { partnerId, commissionCents: 0, materialCents: 0, transferCents: 0 };
}

/** Rows by partner, made on first use and kept in first-seen order. */
function transferLedger() {
	const rows = new Map<string | null, PartnerTransfer>();
	const rowOf = (partnerId: string | null): PartnerTransfer => {
		const row = rows.get(partnerId) ?? emptyTransfer(partnerId);
		rows.set(partnerId, row);
		return row;
	};
	return { rows, rowOf };
}

/** The unassigned line is kept only when it carries an amount. */
function isShownLine(row: PartnerTransfer): boolean {
	return row.partnerId !== null || row.transferCents !== 0;
}

/**
 * The transfers of a month, one line per partner with movement: every receipt
 * of the month frozen with a partner gives that partner a line (even at 0%),
 * and so does every appointment of the month with material. Commissions follow the
 * receipt date and the receipt's partner; material follows the appointment date and
 * the appointment's current partner. What has no partner lands on the `null` line,
 * so the lines always add up to the month's commissions plus material.
 *
 * The inputs may contain other months; they are filtered here.
 *
 * Example: `partnerTransfers({ month: "2027-03", appointments, receipts })` →
 * `[{ partnerId: "p1", commissionCents: 8000, materialCents: 5000, transferCents: 13_000 }]`.
 */
export function partnerTransfers(input: {
	month: YearMonth;
	appointments: Iterable<TransferAppointment>;
	receipts: Iterable<TransferReceipt>;
}): PartnerTransfer[] {
	const { rows, rowOf } = transferLedger();
	for (const receipt of input.receipts) {
		if (!isInMonth(receipt.date, input.month)) continue;
		rowOf(receipt.terms.partnerId).commissionCents += commissionOf(receipt);
	}
	for (const appointment of input.appointments) {
		if (!hasMaterial(appointment) || !isInMonth(appointment.date, input.month))
			continue;
		rowOf(appointment.partnerId).materialCents += appointment.materialCents;
	}
	for (const row of rows.values()) {
		row.transferCents = row.commissionCents + row.materialCents;
	}
	return [...rows.values()].filter(isShownLine);
}

/**
 * Adds transfer lines partner by partner (the year's totals from its months).
 *
 * Example: `sumTransfers([march.partners, april.partners])`.
 */
export function sumTransfers(
	groups: Iterable<readonly PartnerTransfer[]>,
): PartnerTransfer[] {
	const { rows, rowOf } = transferLedger();
	for (const group of groups) {
		for (const line of group) {
			const row = rowOf(line.partnerId);
			row.commissionCents += line.commissionCents;
			row.materialCents += line.materialCents;
			row.transferCents += line.transferCents;
		}
	}
	return [...rows.values()];
}

/**
 * One partner's line among `transfers` (`null`: the line without partner); a
 * line of zeros when the partner is not there.
 *
 * Example: `transferLine(march.partners, partnerId).transferCents` → `13_000`.
 */
export function transferLine(
	transfers: readonly PartnerTransfer[],
	partnerId: string | null,
): PartnerTransfer {
	return (
		transfers.find((row) => row.partnerId === partnerId) ?? emptyTransfer(partnerId)
	);
}

/** Sum of every line, the one without partner included. */
export function transferTotal(transfers: readonly PartnerTransfer[]): Cents {
	return transfers.reduce((total, row) => total + row.transferCents, 0);
}

/** A partner as far as listing transfers needs it. */
export interface TransferPartner {
	id: string;
	name: string;
	active: boolean;
}

/** A transfer line with who it is for; `partner: null` is "sem parceiro". */
export interface TransferRow extends PartnerTransfer {
	partner: TransferPartner | null;
}

/**
 * The transfer lines a screen lists, in the order of `partners`: a partner
 * appears when it has a line (any commission or material movement, even
 * adding up to zero) or is active. The line without partner comes last, only
 * when it has an amount. The one rule of "who appears" for the month
 * statement, the yearly table and the partner report.
 *
 * Example: `transferRows(partners, summary.partners)` → one row per partner.
 */
export function transferRows(
	partners: readonly TransferPartner[],
	transfers: readonly PartnerTransfer[],
): TransferRow[] {
	const moved = new Set(transfers.map((row) => row.partnerId));
	const rows: TransferRow[] = partners
		.filter((partner) => partner.active || moved.has(partner.id))
		.map(({ id, name, active }) => ({
			...transferLine(transfers, id),
			partner: { id, name, active },
		}));
	if (moved.has(null)) rows.push({ ...transferLine(transfers, null), partner: null });
	return rows;
}
