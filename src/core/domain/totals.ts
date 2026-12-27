import type { Settlement } from "./appointment.ts";
import type { Cents } from "./money.ts";
import { searchKey } from "./text.ts";

/**
 * Totals and filters of the monthly lists. Pure, so the use cases and the
 * screens (which narrow a loaded month by name without a round trip) give the
 * same numbers.
 */

export interface AppointmentTotals {
	count: number;
	billedCents: Cents;
	/** Everything received for the listed appointments, in any month. */
	receivedCents: Cents;
	/** Sum of the balances still to receive; overpaid appointments count as zero. */
	openCents: Cents;
	/** Sum of what was received beyond the amount of overpaid appointments. */
	overpaidCents: Cents;
}

/**
 * Example: `appointmentTotals([{ amountCents: 10_000, settlement: settlement(10_000, 4000) }])`
 * → `{ count: 1, billedCents: 10_000, receivedCents: 4000, openCents: 6000, overpaidCents: 0 }`.
 */
export function appointmentTotals(
	appointments: Iterable<{ amountCents: Cents; settlement: Settlement }>,
): AppointmentTotals {
	const totals: AppointmentTotals = {
		count: 0,
		billedCents: 0,
		receivedCents: 0,
		openCents: 0,
		overpaidCents: 0,
	};
	for (const appointment of appointments) {
		totals.count += 1;
		totals.billedCents += appointment.amountCents;
		totals.receivedCents += appointment.settlement.receivedCents;
		totals.openCents += appointment.settlement.openCents;
		totals.overpaidCents += appointment.settlement.overpaidCents;
	}
	return totals;
}

export interface ReceiptTotals {
	count: number;
	receivedCents: Cents;
	commissionCents: Cents;
}

interface TotalledReceipt {
	amountCents: Cents;
	commissionCents: Cents;
}

/** Sums receipts one by one: the commission was rounded on each of them. */
export function receiptTotals(receipts: Iterable<TotalledReceipt>): ReceiptTotals {
	const totals: ReceiptTotals = {
		count: 0,
		receivedCents: 0,
		commissionCents: 0,
	};
	for (const receipt of receipts) {
		totals.count += 1;
		totals.receivedCents += receipt.amountCents;
		totals.commissionCents += receipt.commissionCents;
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
 * Whether a patient's or payer's name contains what was typed, ignoring case
 * and accents. An empty search matches everything.
 *
 * Example: `nameMatches("João", "joa")` → `true`.
 */
export function nameMatches(name: string, typed: string): boolean {
	const term = searchKey(typed);
	return term === "" || searchKey(name).includes(term);
}
