import { type Concern, invoiceConcerns } from "../core/domain/confirmation.ts";
import type { IsoDate } from "../core/domain/dates.ts";
import { missingInvoiceCents } from "../core/domain/invoice.ts";
import type { BasisPoints, Cents } from "../core/domain/money.ts";
import type { InvoicedSoFar } from "../core/ports/index.ts";
import type { FieldErrors } from "../lib/field-problems.ts";

/** What the invoice line of a form holds while "Com nota fiscal" is ticked. */
export interface InvoiceDraft {
	/** Off: it should have an invoice, not issued yet. */
	issued: boolean;
	issueDate: IsoDate;
	/** Undefined while untouched: it follows the value of what it is for. */
	amountCents: Cents | null | undefined;
	number: string;
	/** Undefined while untouched: the clinic's rate. Null: not a percentage. */
	taxRateBps?: BasisPoints | null;
}

/** What the use cases take as the invoice saved together (`issuedNow`). */
export interface InvoiceInput {
	issueDate: IsoDate;
	amountCents: Cents;
	number: string;
	taxRateBps?: BasisPoints;
}

/** Where each thing of an invoice the server may refuse is typed (`InvoiceInputs`). */
export const INVOICE_FIELD_IDS = {
	issueDate: "invoice-date",
	amountCents: "invoice-amount",
	number: "invoice-number",
	taxRateBps: "invoice-tax-rate",
};

/** The same, for an invoice saved together with what it is for. */
export const ISSUED_FIELD_IDS = {
	issueDate: "invoice-date",
	"invoice.issueDate": "invoice-date",
	"invoice.amountCents": "invoice-amount",
	"invoice.number": "invoice-number",
	"invoice.taxRateBps": "invoice-tax-rate",
};

export const INVALID_INVOICE_AMOUNT =
	"Valor da nota inválido. Use um número como 150,00.";

export const INVALID_TAX_RATE =
	"Alíquota inválida. Use um número de 0 a 100, como 6 ou 6,5.";

/**
 * The line as it opens: issued today, for the whole value.
 *
 * Example: `newInvoiceDraft("2027-03-15")` → `{ issued: true, issueDate: "2027-03-15", ... }`.
 */
export function newInvoiceDraft(today: IsoDate, issued = true): InvoiceDraft {
	return { issued, issueDate: today, amountCents: undefined, number: "" };
}

/** The amount the invoice will have: what was typed, or the whole value. */
export function invoiceDraftCents(
	draft: Pick<InvoiceDraft, "amountCents">,
	totalCents: Cents | null,
): Cents | null {
	return draft.amountCents === undefined ? totalCents : draft.amountCents;
}

/**
 * What is wrong with the invoice's fields, by their ids in `InvoiceInputs`.
 *
 * Example: `invoiceProblems({ amountCents: 100, taxRateBps: null })` →
 * `{ "invoice-tax-rate": INVALID_TAX_RATE }`.
 */
export function invoiceProblems(
	fields: Pick<InvoiceDraft, "taxRateBps"> & { amountCents?: Cents | null },
): FieldErrors {
	const isAmountWrong = fields.amountCents === null;
	return {
		...(isAmountWrong ? { "invoice-amount": INVALID_INVOICE_AMOUNT } : {}),
		...(fields.taxRateBps === null ? { "invoice-tax-rate": INVALID_TAX_RATE } : {}),
	};
}

/**
 * The invoice to save with the form; null when there is none to register now.
 *
 * Example: `readInvoiceDraft(newInvoiceDraft(today), 40_000)` →
 * `{ value: { issueDate: today, amountCents: 40_000, number: "" } }`.
 */
export function readInvoiceDraft(
	draft: InvoiceDraft | null,
	totalCents: Cents | null,
): { value: InvoiceInput | null } | { fields: FieldErrors } {
	if (!draft?.issued) return { value: null };
	const amountCents = invoiceDraftCents(draft, totalCents);
	const { issueDate, number, taxRateBps } = draft;
	if (amountCents === null || taxRateBps === null) {
		return { fields: invoiceProblems({ amountCents, taxRateBps }) };
	}
	return { value: { issueDate, amountCents, number, taxRateBps } };
}

/**
 * What to confirm about an invoice (`invoiceConcerns`). One dated ahead is
 * refused at its field: asking to confirm that same date would contradict it.
 */
export function issueConcerns(input: Parameters<typeof invoiceConcerns>[0]): Concern[] {
	const concerns = invoiceConcerns(input);
	if (input.issueDate <= input.today) return concerns;
	return concerns.filter((concern) => concern.kind !== "far-invoice");
}

/** What the form asks to confirm about the invoice it is going to register. */
export function invoiceDraftConcerns(
	draft: InvoiceDraft | null,
	totalCents: Cents | null,
	today: IsoDate,
): Concern[] {
	if (!draft?.issued || totalCents === null) return [];
	const amountCents = invoiceDraftCents(draft, totalCents);
	if (amountCents === null) return [];
	const { issueDate } = draft;
	return issueConcerns({ issueDate, amountCents, valueCents: totalCents, today });
}

/**
 * What the button to the invoices of other revenue says: how many there are and
 * whether something is still to be issued. Null: it has none and needs none.
 *
 * Example: `invoicesExitLabel({ hasInvoice: true, amountCents: 40_000,
 * invoiced: { count: 1, amountCents: 10_000 } })` → `"Notas fiscais (1), falta emitir…"`.
 */
export function invoicesExitLabel(revenue: {
	hasInvoice: boolean;
	amountCents: Cents;
	invoiced: InvoicedSoFar;
}): string | null {
	const { count, amountCents } = revenue.invoiced;
	if (count === 0) return revenue.hasInvoice ? "Nota a emitir…" : null;
	const isMissing = missingInvoiceCents(revenue, amountCents) > 0;
	return `Notas fiscais (${count})${isMissing ? ", falta emitir" : ""}…`;
}
