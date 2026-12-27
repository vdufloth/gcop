import type { IsoDate } from "../core/domain/dates.ts";
import type { Cents } from "../core/domain/money.ts";

/** What the invoice line of a form holds while "Com nota fiscal" is ticked. */
export interface InvoiceDraft {
	/** Off: it should have an invoice, not issued yet. */
	issued: boolean;
	issueDate: IsoDate;
	/** Undefined while untouched: it follows the value of what it is for. */
	amountCents: Cents | null | undefined;
	number: string;
}

/** What the use cases take as the invoice saved together (`issuedNow`). */
export interface InvoiceInput {
	issueDate: IsoDate;
	amountCents: Cents;
	number: string;
}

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
	const { issueDate, number } = draft;
	return { value: { issueDate, amountCents, number } };
}
