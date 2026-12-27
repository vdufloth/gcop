import type { IsoDate } from "../domain/dates.ts";
import type { ReceiptTerms } from "../domain/entry.ts";
import type { Cents } from "../domain/money.ts";

/** A payment (or installment) of an entry. */
export interface NewReceipt {
	id: string;
	entryId: string;
	date: IsoDate;
	amountCents: Cents;
	paymentMethodId: string | null;
	notes: string | null;
	/**
	 * The entry's invoice flag, tax rate, commission rate and partner at the
	 * moment the receipt was registered. Written once; no edit changes it.
	 */
	terms: ReceiptTerms;
}

/** A receipt as stored. `version` starts at 1 and grows by one on every edit. */
export interface ReceiptRecord extends NewReceipt {
	version: number;
}

/** What an edit may change; a receipt never moves to another entry nor gets new terms. */
export type ReceiptChanges = Pick<
	NewReceipt,
	"date" | "amountCents" | "paymentMethodId" | "notes"
>;

/** The entry a receipt belongs to, as far as lists and dialogs need it. */
export interface ReceiptEntry {
	date: IsoDate;
	amountCents: Cents;
	/** Everything received for the entry so far, this receipt included. */
	receivedCents: Cents;
	patientName: string;
	procedureName: string | null;
}

/**
 * Where received money came from: an entry, or a payer directly ("outra
 * receita", see `other-revenue.ts`).
 */
export type ReceiptSource =
	| { of: "entry"; entryId: string; entry: ReceiptEntry }
	| {
			of: "other";
			payerId: string;
			payerName: string;
			description: string | null;
			/** When it had been expected, if it was registered before it arrived. */
			expectedDate: IsoDate | null;
	  };

/** Money that arrived, from an entry or from a payer. Never what is still expected. */
export interface ReceiptListItem extends Omit<ReceiptRecord, "entryId"> {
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
	entryId?: string;
}

/**
 * The lists cover all money that arrived; everything about one receipt
 * (insert, find, update, delete) is only for payments of an entry. Other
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
	receivedFor(clinicId: string, entryId: string): Promise<Cents>;
	/** How many receipts the entry has. */
	countFor(clinicId: string, entryId: string): Promise<number>;
}
