import type { ReceiptBreakdown, Settlement } from "./entry.ts";
import type { Cents } from "./money.ts";
import { searchKey } from "./text.ts";

/**
 * Totals and filters of the monthly lists. Pure, so the use cases and the
 * screens (which narrow a loaded month by name without a round trip) give the
 * same numbers.
 */

export interface EntryTotals {
	count: number;
	billedCents: Cents;
	/** Everything received for the listed entries, in any month. */
	receivedCents: Cents;
	/** Sum of the balances still to receive; overpaid entries count as zero. */
	openCents: Cents;
	/** Sum of what was received beyond the amount of overpaid entries. */
	overpaidCents: Cents;
}

/**
 * Example: `entryTotals([{ amountCents: 10_000, settlement: settlement(10_000, 4000) }])`
 * → `{ count: 1, billedCents: 10_000, receivedCents: 4000, openCents: 6000, overpaidCents: 0 }`.
 */
export function entryTotals(
	entries: Iterable<{ amountCents: Cents; settlement: Settlement }>,
): EntryTotals {
	const totals: EntryTotals = {
		count: 0,
		billedCents: 0,
		receivedCents: 0,
		openCents: 0,
		overpaidCents: 0,
	};
	for (const entry of entries) {
		totals.count += 1;
		totals.billedCents += entry.amountCents;
		totals.receivedCents += entry.settlement.receivedCents;
		totals.openCents += entry.settlement.openCents;
		totals.overpaidCents += entry.settlement.overpaidCents;
	}
	return totals;
}

export interface ReceiptTotals {
	count: number;
	receivedCents: Cents;
	taxCents: Cents;
	commissionCents: Cents;
	profitCents: Cents;
}

interface TotalledReceipt {
	amountCents: Cents;
	breakdown: ReceiptBreakdown;
}

/** Sums receipts one by one: tax and commission were rounded on each of them. */
export function receiptTotals(receipts: Iterable<TotalledReceipt>): ReceiptTotals {
	const totals: ReceiptTotals = {
		count: 0,
		receivedCents: 0,
		taxCents: 0,
		commissionCents: 0,
		profitCents: 0,
	};
	for (const receipt of receipts) {
		totals.count += 1;
		totals.receivedCents += receipt.amountCents;
		totals.taxCents += receipt.breakdown.taxCents;
		totals.commissionCents += receipt.breakdown.commissionCents;
		totals.profitCents += receipt.breakdown.profitCents;
	}
	return totals;
}

export interface MethodTotal {
	/** Null gathers the receipts without a payment method. */
	paymentMethodId: string | null;
	paymentMethodName: string | null;
	count: number;
	receivedCents: Cents;
}

/**
 * Received per payment method, largest first.
 *
 * Example: two Pix receipts of 100,00 and one in cash of 50,00 →
 * `[{ paymentMethodName: "Pix", count: 2, receivedCents: 20_000 }, { ..."Dinheiro", 5000 }]`.
 */
export function totalsByMethod(
	receipts: Iterable<{
		amountCents: Cents;
		paymentMethodId: string | null;
		paymentMethodName: string | null;
	}>,
): MethodTotal[] {
	const byMethod = new Map<string, MethodTotal>();
	for (const receipt of receipts) {
		const key = receipt.paymentMethodId ?? "";
		const row = byMethod.get(key) ?? {
			paymentMethodId: receipt.paymentMethodId,
			paymentMethodName: receipt.paymentMethodName,
			count: 0,
			receivedCents: 0,
		};
		row.count += 1;
		row.receivedCents += receipt.amountCents;
		byMethod.set(key, row);
	}
	return [...byMethod.values()].sort((a, b) => b.receivedCents - a.receivedCents);
}

/**
 * Whether the patient or payer name contains what was typed, ignoring case and
 * accents. An empty search matches everything.
 *
 * Example: `billedToMatches({ patientName: "João", payerName: null }, "joa")` → `true`.
 */
export function billedToMatches(
	who: { patientName: string | null; payerName: string | null },
	typed: string,
): boolean {
	const term = searchKey(typed);
	if (term === "") return true;
	return searchKey(who.patientName ?? who.payerName ?? "").includes(term);
}
