import type { ReceiptTerms } from "../domain/appointment.ts";
import type { IsoDate } from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";
import type { InvoicedSoFar } from "./invoice.ts";

/** A payment (or installment) of an appointment. */
export interface NewReceipt {
	id: string;
	appointmentId: string;
	date: IsoDate;
	amountCents: Cents;
	paymentMethodId: string | null;
	notes: string | null;
	/**
	 * The appointment's commission rate and partner at the
	 * moment the receipt was registered. Written once; no edit changes it.
	 */
	terms: ReceiptTerms;
}

/** A receipt as stored. `version` starts at 1 and grows by one on every edit. */
export interface ReceiptRecord extends NewReceipt {
	version: number;
}

/** What an edit may change; a receipt never moves to another appointment nor gets new terms. */
export type ReceiptChanges = Pick<
	NewReceipt,
	"date" | "amountCents" | "paymentMethodId" | "notes"
>;

/** The appointment a receipt belongs to, as far as lists and dialogs need it. */
export interface ReceiptAppointment {
	date: IsoDate;
	amountCents: Cents;
	/** Everything received for the appointment so far, this receipt included. */
	receivedCents: Cents;
	patientName: string;
	procedureName: string | null;
}

/**
 * Where received money came from: an appointment, or a payer directly ("outra
 * receita", see `other-revenue.ts`).
 */
export type ReceiptSource =
	| { of: "appointment"; appointmentId: string; appointment: ReceiptAppointment }
	| {
			of: "other";
			payerId: string;
			payerName: string;
			description: string | null;
			/** When it had been expected, if it was registered before it arrived. */
			expectedDate: IsoDate | null;
			hasInvoice: boolean;
			invoiced: InvoicedSoFar;
	  };

/** Money that arrived, from an appointment or from a payer. Never what is still expected. */
export interface ReceiptListItem extends Omit<ReceiptRecord, "appointmentId"> {
	paymentMethodName: string | null;
	/** Name of the partner frozen on the receipt (`terms.partnerId`). */
	partnerName: string | null;
	source: ReceiptSource;
}

/** A receipt as far as statements and transfers need it, without any name. */
export interface StatementReceipt {
	id: string;
	date: IsoDate;
	amountCents: Cents;
	paymentMethodId: string | null;
	terms: ReceiptTerms;
	source: ReceiptSource["of"];
}

export interface ReceiptFilter {
	/** Receipt date within [from, to]; both or neither. */
	from?: IsoDate;
	to?: IsoDate;
	appointmentId?: string;
}

/**
 * The lists cover all money that arrived; everything about one receipt
 * (insert, find, update, delete) is only for payments of an appointment. Other
 * revenue is written through `OtherRevenueRepository`.
 */
export interface ReceiptRepository {
	/**
	 * Stores a new receipt at version 1. An id already in use (by this clinic
	 * or any other) is refused with a `DomainError`.
	 */
	insert(clinicId: string, receipt: NewReceipt): Promise<void>;
	findById(clinicId: string, receiptId: string): Promise<ReceiptRecord | null>;
	/** Oldest first. */
	list(clinicId: string, filter: ReceiptFilter): Promise<ReceiptListItem[]>;
	/** The receipts dated within [from, to] as statements read them. Oldest first. */
	listForStatement(
		clinicId: string,
		period: { from: IsoDate; to: IsoDate },
	): Promise<StatementReceipt[]>;
	/**
	 * Writes the changes only if the receipt is still at `expectedVersion`, and
	 * moves it to the next one. False: nothing was written (someone else edited).
	 */
	update(
		clinicId: string,
		receiptId: string,
		changes: ReceiptChanges,
		expectedVersion: number,
	): Promise<boolean>;
	delete(clinicId: string, receiptId: string): Promise<void>;
	receivedFor(clinicId: string, appointmentId: string): Promise<Cents>;
	/** How many receipts the appointment has. */
	countFor(clinicId: string, appointmentId: string): Promise<number>;
}
