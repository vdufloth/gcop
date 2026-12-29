import {
	addMonths,
	daysBetween,
	type IsoDate,
	monthOf,
	type YearMonth,
} from "./dates.ts";
import { dueDateIn } from "./expense-series.ts";
import { type Cents, sumCents } from "./money.ts";
import type { PartnerTransfer } from "./transfers.ts";

/*
 * Whether the clinic paid what it owes a partner for a month. The amount owed
 * is always computed (`transfers.ts`); what is stored is one payment per
 * partner and month, so a later change of the month shows as a difference.
 */

/** A payment as far as the rules need it. */
export interface TransferPaid {
	paidDate: IsoDate;
	amountCents: Cents;
}

/**
 * "none": nothing owed and nothing paid. "underpaid" and "overpaid": paid, and
 * the month's total is not the amount paid.
 */
export type TransferStatus =
	"none" | "due" | "overdue" | "paid" | "underpaid" | "overpaid";

export interface TransferSettlement {
	status: TransferStatus;
	dueDate: IsoDate;
	/** Whole days past the due date; 0 unless "overdue". */
	daysLate: number;
	/** What is still to pay: the whole total when nothing was paid. */
	missingCents: Cents;
	/** Paid beyond the total. */
	excessCents: Cents;
}

/**
 * When the transfer of `month` falls due: on `dueDay` of the month after, or on
 * its last day when it is shorter.
 *
 * Example: `transferDueDate("2027-01", 31)` → `"2027-02-28"`.
 */
export function transferDueDate(month: YearMonth, dueDay: number): IsoDate {
	return dueDateIn(addMonths(month, 1), dueDay);
}

function statusOf(
	totalCents: Cents,
	payment: TransferPaid | null,
	isLate: boolean,
): TransferStatus {
	if (payment === null) {
		if (totalCents <= 0) return "none";
		return isLate ? "overdue" : "due";
	}
	if (payment.amountCents === totalCents) return "paid";
	return payment.amountCents < totalCents ? "underpaid" : "overpaid";
}

/**
 * How a partner's transfer of a month stands: what was paid against what the
 * month adds up to now. On the due date itself it is not late yet.
 *
 * Example: `transferSettlement({ month: "2027-02", totalCents: 45_269, payment:
 * { paidDate: "2027-03-10", amountCents: 41_269 }, dueDay: 10, today: "2027-03-15" })`
 * → `{ status: "underpaid", missingCents: 4000, … }`.
 */
export function transferSettlement(input: {
	month: YearMonth;
	totalCents: Cents;
	payment: TransferPaid | null;
	dueDay: number;
	today: IsoDate;
}): TransferSettlement {
	const { totalCents, payment, today } = input;
	const dueDate = transferDueDate(input.month, input.dueDay);
	const status = statusOf(totalCents, payment, dueDate < today);
	const paidCents = payment?.amountCents ?? 0;
	return {
		status,
		dueDate,
		daysLate: status === "overdue" ? daysBetween(dueDate, today) : 0,
		missingCents: Math.max(0, totalCents - paidCents),
		excessCents: Math.max(0, paidCents - totalCents),
	};
}

/** The transfers of a month, as `partnerTransfers` gives them. */
export interface MonthTransfers {
	month: YearMonth;
	partners: readonly PartnerTransfer[];
}

/** A payment with the transfer it is for. */
export interface CashTransferPayment extends TransferPaid {
	partnerId: string;
	/** The month of the transfer. */
	month: YearMonth;
}

export interface TransferCells {
	/** What was paid, in the month of the payment. */
	paid: Cents[];
	/** Without a payment: commissions in the month of the receipt. */
	commission: Cents[];
	/** Without a payment: material in the month of the appointment. */
	material: Cents[];
	/** What has no partner (material), in its month: it can never have a payment. */
	unassigned: Cents[];
	/**
	 * What lacks of transfers paid short, in the month they fell due. No money
	 * left yet, so it is in none of the others.
	 */
	missing: Cents[];
	/** The same of the last month, which falls due after `months`. */
	missingAfterCents: Cents;
}

const keyOf = (partnerId: string, month: YearMonth) => `${month}:${partnerId}`;

/**
 * The transfers in the cash flow of `months`. One with a payment counts once,
 * by the amount paid, in the month it was paid, and leaves its own month
 * altogether; one without stays in its own month, as the Resumo counts
 * it, and so does the line without a partner, told apart. What a short payment lacks is only told
 * apart, in `missing`, so it neither vanishes nor counts twice.
 *
 * `transfers` must reach one month before `months`, whose due dates fall in the
 * first of them; `payments` are those of the months in `transfers` and those
 * paid within `months`, each one once.
 *
 * Example: February's 452,69 paid with 412,69 on "2027-03-10" → March `paid`
 * 41_269 and `missing` 4000; February nothing.
 */
export function transferCells(input: {
	months: readonly YearMonth[];
	transfers: Iterable<MonthTransfers>;
	payments: Iterable<CashTransferPayment>;
}): TransferCells {
	const { months } = input;
	const empty = () => months.map(() => 0);
	const cells = {
		paid: empty(),
		commission: empty(),
		material: empty(),
		unassigned: empty(),
		missing: empty(),
		missingAfterCents: 0,
	};
	const last = months[months.length - 1];
	const add = (row: Cents[], month: YearMonth, cents: Cents) => {
		const at = months.indexOf(month);
		if (at >= 0) row[at] = (row[at] ?? 0) + cents;
	};
	const paidOf = new Map<string, Cents>();
	for (const payment of input.payments) {
		paidOf.set(keyOf(payment.partnerId, payment.month), payment.amountCents);
		add(cells.paid, monthOf(payment.paidDate), payment.amountCents);
	}
	for (const { month, partners } of input.transfers) {
		for (const row of partners) {
			if (row.partnerId === null) {
				add(cells.unassigned, month, row.transferCents);
				continue;
			}
			const paid = paidOf.get(keyOf(row.partnerId, month));
			if (paid === undefined) {
				add(cells.commission, month, row.commissionCents);
				add(cells.material, month, row.materialCents);
				continue;
			}
			const missing = Math.max(0, row.transferCents - paid);
			if (month === last) cells.missingAfterCents += missing;
			else add(cells.missing, addMonths(month, 1), missing);
		}
	}
	return cells;
}

/**
 * The transfers that had already fallen due on `today`, each as a payment of
 * its whole total on its due date. Nothing owed, no payment; the line without a
 * partner goes to nobody.
 *
 * Example: February's 100,00 of a partner, seen on "2027-03-15" with day 10 →
 * `[{ partnerId, month: "2027-02", paidDate: "2027-03-10", amountCents: 10_000 }]`.
 */
export function pastTransfers(
	transfers: Iterable<MonthTransfers>,
	dueDay: number,
	today: IsoDate,
): CashTransferPayment[] {
	const past: CashTransferPayment[] = [];
	for (const { month, partners } of transfers) {
		const paidDate = transferDueDate(month, dueDay);
		if (paidDate > today) continue;
		for (const { partnerId, transferCents } of partners) {
			if (partnerId === null || transferCents <= 0) continue;
			past.push({ partnerId, month, paidDate, amountCents: transferCents });
		}
	}
	return past;
}

/** What is still to pay in a list of settlements. */
export function missingTotal(settlements: readonly TransferSettlement[]): Cents {
	return sumCents(settlements.map((each) => each.missingCents));
}
