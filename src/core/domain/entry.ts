import type { IsoDate } from "./dates.ts";
import { applyRate, type BasisPoints, type Cents } from "./money.ts";

/**
 * A revenue entry ("lançamento"): either a patient appointment or a contract /
 * other revenue billed to a payer. Rates are frozen on the entry when it is
 * created, so later changes to clinic settings never rewrite history.
 */
export type EntryKind = "appointment" | "contract";

export interface EntryFinancials {
	amountCents: Cents;
	hasInvoice: boolean;
	taxRateBps: BasisPoints;
	commissionRateBps: BasisPoints;
	materialCents: Cents;
}

export interface Entry extends EntryFinancials {
	id: string;
	kind: EntryKind;
	date: IsoDate;
	partnerId: string | null;
}

export interface Forecast {
	taxCents: Cents;
	commissionCents: Cents;
	/** Commission plus material advanced by the partner. */
	transferCents: Cents;
	profitCents: Cents;
}

/** Expected result of an entry if it is paid in full. */
export function forecast(entry: EntryFinancials): Forecast {
	const taxCents = entry.hasInvoice
		? applyRate(entry.amountCents, entry.taxRateBps)
		: 0;
	const commissionCents = applyRate(entry.amountCents, entry.commissionRateBps);
	const transferCents = commissionCents + entry.materialCents;
	return {
		taxCents,
		commissionCents,
		transferCents,
		profitCents: entry.amountCents - taxCents - transferCents,
	};
}

/**
 * Commission rate to freeze on an entry that is being created or edited.
 *
 * - no partner: 0;
 * - a rate typed for this entry (`overrideBps`) wins;
 * - same partner as before the edit: the rate already frozen stays;
 * - otherwise (new entry or another partner): the partner's current rate.
 *
 * Example: `commissionRateToFreeze({ partner: { id: "p1", commissionRateBps: 5000 },
 * previous: { partnerId: "p1", commissionRateBps: 4000 } })` → `4000`.
 */
export function commissionRateToFreeze(input: {
	partner: { id: string; commissionRateBps: BasisPoints } | null;
	overrideBps?: BasisPoints | null;
	previous?: { partnerId: string | null; commissionRateBps: BasisPoints } | null;
}): BasisPoints {
	const { partner, overrideBps, previous } = input;
	if (!partner) return 0;
	if (overrideBps !== undefined && overrideBps !== null) return overrideBps;
	if (previous && previous.partnerId === partner.id) return previous.commissionRateBps;
	return partner.commissionRateBps;
}

export type SettlementStatus = "open" | "partial" | "paid";

export interface Settlement {
	receivedCents: Cents;
	/** Still to receive; never negative (see `overpaidCents`). */
	openCents: Cents;
	/** Received beyond the amount; 0 unless the entry was overpaid. */
	overpaidCents: Cents;
	status: SettlementStatus;
}

/**
 * Where an entry stands. An overpaid entry is "paid" with `openCents` 0 and
 * the excess in `overpaidCents`, so sums of open balances never shrink because
 * of someone else's overpayment.
 *
 * Example: `settlement(10_000, 12_000)` → `{ receivedCents: 12_000, openCents: 0,
 * overpaidCents: 2000, status: "paid" }`.
 */
export function settlement(amountCents: Cents, receivedCents: Cents): Settlement {
	const balanceCents = amountCents - receivedCents;
	const status: SettlementStatus =
		receivedCents <= 0 ? "open" : balanceCents <= 0 ? "paid" : "partial";
	return {
		receivedCents,
		openCents: Math.max(0, balanceCents),
		overpaidCents: Math.max(0, -balanceCents),
		status,
	};
}

/**
 * Amount minus received, negative when overpaid: the spreadsheet's "em aberto"
 * of one entry.
 *
 * Example: `nettedBalanceCents(settlement(10_000, 12_000))` → `-2000`.
 */
export function nettedBalanceCents(
	settled: Pick<Settlement, "openCents" | "overpaidCents">,
): Cents {
	return settled.openCents - settled.overpaidCents;
}

/**
 * How much a receipt of `amountCents` exceeds the outstanding balance; 0 when
 * it fits. Receiving more than the balance is allowed (the spreadsheet did it:
 * "Pago" whenever the balance is ≤ 0), so this only feeds a warning.
 *
 * Example: `overpaymentCents(10_000, 12_000)` → `2000`.
 */
export function overpaymentCents(openCents: Cents, amountCents: Cents): Cents {
	return Math.max(0, amountCents - Math.max(0, openCents));
}

/**
 * The financial terms a receipt is computed with. They are copied from the
 * entry when the receipt is registered and never change afterwards, so editing
 * the entry later does not rewrite what was already realized.
 */
export interface ReceiptTerms {
	partnerId: string | null;
	hasInvoice: boolean;
	taxRateBps: BasisPoints;
	commissionRateBps: BasisPoints;
}

/**
 * The terms a receipt registered now would freeze: the entry's current ones.
 *
 * Example: `receiptTermsOf(entry)` → `{ partnerId, hasInvoice, taxRateBps, commissionRateBps }`.
 */
export function receiptTermsOf(entry: ReceiptTerms): ReceiptTerms {
	return {
		partnerId: entry.partnerId,
		hasInvoice: entry.hasInvoice,
		taxRateBps: entry.taxRateBps,
		commissionRateBps: entry.commissionRateBps,
	};
}

export interface ReceiptBreakdown {
	taxCents: Cents;
	commissionCents: Cents;
	profitCents: Cents;
}

/**
 * Cash-basis result of one receipt, from the terms frozen on it. Tax and
 * commission apply to the amount actually received; material is not deducted
 * here (it belongs to the month of the entry, see the monthly summary).
 */
export function receiptBreakdown(
	terms: Pick<ReceiptTerms, "hasInvoice" | "taxRateBps" | "commissionRateBps">,
	receivedCents: Cents,
): ReceiptBreakdown {
	const taxCents = terms.hasInvoice ? applyRate(receivedCents, terms.taxRateBps) : 0;
	const commissionCents = applyRate(receivedCents, terms.commissionRateBps);
	return {
		taxCents,
		commissionCents,
		profitCents: receivedCents - taxCents - commissionCents,
	};
}
