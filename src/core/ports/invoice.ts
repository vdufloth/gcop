import type { IsoDate } from "../domain/dates.ts";
import type { InvoiceFinancials } from "../domain/invoice.ts";
import type { Cents } from "../domain/money.ts";

/** What an invoice was issued for: an appointment, or other revenue. */
export type InvoiceSource =
	{ of: "appointment"; appointmentId: string } | { of: "other"; revenueId: string };

/** A "nota fiscal" the clinic issued. */
export interface NewInvoice extends InvoiceFinancials {
	id: string;
	source: InvoiceSource;
	issueDate: IsoDate;
	/** The number printed on it, when someone typed it. */
	number: string | null;
}

/** An invoice as stored; `version` starts at 1 and grows on every edit. */
export interface InvoiceRecord extends NewInvoice {
	version: number;
}

/** What an edit may change; the source stays. */
export type InvoiceChanges = Pick<
	NewInvoice,
	"issueDate" | "amountCents" | "number" | "taxRateBps"
>;

/** Who and what an invoice is for, as lists show it. */
export interface InvoicedNames {
	/** The patient, or the payer. */
	who: string;
	/** The procedure, or the description of other revenue. */
	what: string | null;
}

export interface InvoiceListItem extends InvoiceRecord, InvoicedNames {}

/** An invoice as far as statements need it, without any name. */
export type StatementInvoice = Pick<
	InvoiceRecord,
	"issueDate" | "amountCents" | "taxRateBps"
>;

/** The invoices one source has so far: how many, and what they add up to. */
export interface InvoicedSoFar {
	count: number;
	amountCents: Cents;
}

/** Something marked as having an invoice whose invoices do not add up to it yet. */
export interface PendingInvoice extends InvoicedNames {
	source: InvoiceSource;
	/** The appointment's date, or when other revenue arrived or is expected. */
	date: IsoDate;
	/** `date` is only a forecast: the money of this other revenue has not arrived. */
	isExpected: boolean;
	amountCents: Cents;
	invoicedCents: Cents;
}

export interface InvoiceRepository {
	/** Stores at version 1. An id already in use is refused with a `DomainError`. */
	insert(clinicId: string, invoice: NewInvoice): Promise<void>;
	findById(clinicId: string, invoiceId: string): Promise<InvoiceRecord | null>;
	/** Issued within [from, to], or of one source. Oldest first. */
	list(
		clinicId: string,
		filter: { from: IsoDate; to: IsoDate } | InvoiceSource,
	): Promise<InvoiceListItem[]>;
	/** The invoices issued within [from, to] as statements read them. */
	listForStatement(
		clinicId: string,
		period: { from: IsoDate; to: IsoDate },
	): Promise<StatementInvoice[]>;
	/**
	 * What still has to be invoiced, the oldest first: appointments dated up to
	 * `onOrBefore` and other revenue, received or not.
	 */
	listPending(clinicId: string, onOrBefore: IsoDate): Promise<PendingInvoice[]>;
	/** How many `listPending` answers, without reading them. */
	countPending(clinicId: string, onOrBefore: IsoDate): Promise<number>;
	/** How many invoices the source has and what they add up to. */
	totalOf(clinicId: string, source: InvoiceSource): Promise<InvoicedSoFar>;
	/**
	 * Writes only if the invoice is still at `expectedVersion`, and moves it to
	 * the next one. False: nothing was written.
	 */
	update(
		clinicId: string,
		invoiceId: string,
		changes: InvoiceChanges,
		expectedVersion: number,
	): Promise<boolean>;
	delete(clinicId: string, invoiceId: string): Promise<void>;
}
