import type { ReceiptTerms } from "../domain/appointment.ts";
import type { IsoDate } from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";
import type { InvoicedSoFar } from "./invoice.ts";

/**
 * Money from a payer that is not of any appointment ("outra receita"), such as the
 * hours a city hall contracts. Without `date` it is still expected; with it,
 * it is a receipt like the others and shows in the receipt lists.
 */
export interface NewOtherRevenue {
	id: string;
	payerId: string;
	description: string | null;
	/** When the money arrived; null while it is expected. */
	date: IsoDate | null;
	/** When it is (or was) expected; never null while `date` is. */
	expectedDate: IsoDate | null;
	amountCents: Cents;
	paymentMethodId: string | null;
	notes: string | null;
	/** Whether it should have an invoice (the invoices themselves are in `invoice.ts`). */
	hasInvoice: boolean;
	/** Commission rate and partner; fixed once received. */
	terms: ReceiptTerms;
}

/** Other revenue as stored; `version` starts at 1 and grows on every change. */
export interface OtherRevenue extends NewOtherRevenue {
	version: number;
}

export interface OtherRevenueItem extends OtherRevenue {
	payerName: string;
	partnerName: string | null;
	invoiced: InvoicedSoFar;
}

/** Other revenue still to arrive. */
export type ExpectedRevenueItem = OtherRevenueItem & {
	date: null;
	expectedDate: IsoDate;
};

export type OtherRevenueChanges = Omit<NewOtherRevenue, "id">;

export interface OtherRevenueRepository {
	/** Stores at version 1. An id already in use is refused with a `DomainError`. */
	insert(clinicId: string, revenue: NewOtherRevenue): Promise<void>;
	/** Null also for a receipt that pays an appointment. */
	findById(clinicId: string, revenueId: string): Promise<OtherRevenueItem | null>;
	/** What is still to arrive, the earliest expected first. */
	listExpected(clinicId: string): Promise<ExpectedRevenueItem[]>;
	/** Whether the clinic has any, expected or received. */
	hasAny(clinicId: string): Promise<boolean>;
	/**
	 * Writes only if the record is still at `expectedVersion`, and moves it to
	 * the next one. False: nothing was written.
	 */
	update(
		clinicId: string,
		revenueId: string,
		changes: OtherRevenueChanges,
		expectedVersion: number,
	): Promise<boolean>;
	delete(clinicId: string, revenueId: string): Promise<void>;
}
