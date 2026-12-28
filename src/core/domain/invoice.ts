import { applyRate, type BasisPoints, type Cents } from "./money.ts";

/**
 * A "nota fiscal" as the statements read it. The rate is the invoice's
 * own, so a later change of the clinic's never rewrites a month.
 */
export interface InvoiceFinancials {
	amountCents: Cents;
	taxRateBps: BasisPoints;
}

/**
 * Tax of one invoice.
 *
 * Example: `invoiceTaxCents({ amountCents: 40_000, taxRateBps: 600 })` → `2400`.
 */
export function invoiceTaxCents(invoice: InvoiceFinancials): Cents {
	return applyRate(invoice.amountCents, invoice.taxRateBps);
}

export interface InvoiceTotals {
	count: number;
	invoicedCents: Cents;
	taxCents: Cents;
}

/** Adds invoices one by one: the tax is rounded on each of them. */
export function invoiceTotals(invoices: Iterable<InvoiceFinancials>): InvoiceTotals {
	const totals: InvoiceTotals = { count: 0, invoicedCents: 0, taxCents: 0 };
	for (const invoice of invoices) {
		totals.count += 1;
		totals.invoicedCents += invoice.amountCents;
		totals.taxCents += invoiceTaxCents(invoice);
	}
	return totals;
}

/**
 * What is still to be invoiced of an appointment or other revenue marked as
 * having an invoice; 0 when it has none to issue or the invoices cover it.
 *
 * Example: `missingInvoiceCents({ hasInvoice: true, amountCents: 40_000 }, 10_000)` → `30_000`.
 */
export function missingInvoiceCents(
	source: { hasInvoice: boolean; amountCents: Cents },
	invoicedCents: Cents,
): Cents {
	return source.hasInvoice ? Math.max(0, source.amountCents - invoicedCents) : 0;
}

/**
 * Where the invoice of an appointment stands: `pending` while something is
 * still to be issued, `issued` when the invoices cover it, `none` without one.
 */
export type InvoiceState = "none" | "pending" | "issued";

/**
 * Example: `invoiceState({ hasInvoice: true, amountCents: 40_000 }, 10_000)` → `"pending"`.
 * An invoice issued before "Com nota fiscal" was turned off still counts as issued.
 */
export function invoiceState(
	source: { hasInvoice: boolean; amountCents: Cents },
	invoicedCents: Cents,
): InvoiceState {
	if (missingInvoiceCents(source, invoicedCents) > 0) return "pending";
	return invoicedCents > 0 ? "issued" : "none";
}
