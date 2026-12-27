import { type Concern, invoiceConcerns } from "../core/domain/confirmation.ts";
import type { IsoDate } from "../core/domain/dates.ts";
import type { BasisPoints, Cents } from "../core/domain/money.ts";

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
 * The invoice to save with the form; null when there is none to register now.
 *
 * Example: `readInvoiceDraft(newInvoiceDraft(today), 40_000)` →
 * `{ value: { issueDate: today, amountCents: 40_000, number: "" } }`.
 */
export function readInvoiceDraft(
	draft: InvoiceDraft | null,
	totalCents: Cents | null,
): { value: InvoiceInput | null } | { error: string } {
	if (!draft?.issued) return { value: null };
	const amountCents = invoiceDraftCents(draft, totalCents);
	if (amountCents === null) {
		return { error: "Valor da nota inválido. Use um número como 150,00." };
	}
	const { issueDate, number, taxRateBps } = draft;
	if (taxRateBps === null) return { error: INVALID_TAX_RATE };
	return { value: { issueDate, amountCents, number, taxRateBps } };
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
	return invoiceConcerns({ issueDate, amountCents, valueCents: totalCents, today });
}
