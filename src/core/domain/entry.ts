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

export type SettlementStatus = "open" | "partial" | "paid";

export interface Settlement {
	receivedCents: Cents;
	/** Negative when the entry was overpaid. */
	openCents: Cents;
	status: SettlementStatus;
}

export function settlement(amountCents: Cents, receivedCents: Cents): Settlement {
	const openCents = amountCents - receivedCents;
	const status: SettlementStatus =
		receivedCents <= 0 ? "open" : openCents <= 0 ? "paid" : "partial";
	return { receivedCents, openCents, status };
}

export interface ReceiptBreakdown {
	taxCents: Cents;
	commissionCents: Cents;
	profitCents: Cents;
}

/**
 * Cash-basis result of one receipt. Tax and commission apply to the amount
 * actually received; material is not deducted here (it belongs to the month of
 * the entry, see the monthly summary).
 */
export function receiptBreakdown(
	entry: Pick<EntryFinancials, "hasInvoice" | "taxRateBps" | "commissionRateBps">,
	receivedCents: Cents,
): ReceiptBreakdown {
	const taxCents = entry.hasInvoice ? applyRate(receivedCents, entry.taxRateBps) : 0;
	const commissionCents = applyRate(receivedCents, entry.commissionRateBps);
	return {
		taxCents,
		commissionCents,
		profitCents: receivedCents - taxCents - commissionCents,
	};
}
