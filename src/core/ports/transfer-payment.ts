import type { IsoDate, YearMonth } from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";

/** What the clinic paid a partner for a month; at most one per partner and month. */
export interface NewTransferPayment {
	id: string;
	partnerId: string;
	/** The month of the transfer, not of the payment. */
	month: YearMonth;
	paidDate: IsoDate;
	amountCents: Cents;
}

/** A payment as stored; `version` starts at 1 and grows on every change. */
export interface TransferPayment extends NewTransferPayment {
	version: number;
}

export type TransferPaymentChanges = Pick<TransferPayment, "paidDate" | "amountCents">;

export interface TransferPaymentRepository {
	/** Of the transfers of the months between the two (inclusive), in no particular order. */
	listOfMonths(
		clinicId: string,
		range: { from: YearMonth; to: YearMonth },
	): Promise<TransferPayment[]>;
	/** Paid between the two dates (inclusive), whatever the month of the transfer. */
	listPaidBetween(
		clinicId: string,
		range: { from: IsoDate; to: IsoDate },
	): Promise<TransferPayment[]>;
	findById(clinicId: string, paymentId: string): Promise<TransferPayment | null>;
	findOf(
		clinicId: string,
		partnerId: string,
		month: YearMonth,
	): Promise<TransferPayment | null>;
	/**
	 * Stores at version 1. A second payment of the same partner and month is
	 * refused with a `DomainError`.
	 */
	insert(clinicId: string, payment: NewTransferPayment): Promise<void>;
	/** Writes only over `expectedVersion`, moving to the next. False: nothing was written. */
	update(
		clinicId: string,
		paymentId: string,
		changes: TransferPaymentChanges,
		expectedVersion: number,
	): Promise<boolean>;
	/** Deletes only at `expectedVersion`. False: nothing was deleted. */
	delete(
		clinicId: string,
		paymentId: string,
		expectedVersion: number,
	): Promise<boolean>;
}
