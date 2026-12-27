import { describe, expect, it } from "vitest";
import { invoiceTotals, missingInvoiceCents } from "./invoice.ts";

describe("invoiceTotals", () => {
	it("rounds the tax on each invoice, with its own rate", () => {
		const invoices = [
			// 33,33 × 6% = 1,9998 → 2,00
			{ amountCents: 3333, taxRateBps: 600 },
			{ amountCents: 3333, taxRateBps: 600 },
			{ amountCents: 10_000, taxRateBps: 900 },
		];
		expect(invoiceTotals(invoices)).toEqual({
			count: 3,
			invoicedCents: 16_666,
			taxCents: 200 + 200 + 900,
		});
	});
});

describe("missingInvoiceCents", () => {
	it("is what the invoices do not cover yet", () => {
		const source = { hasInvoice: true, amountCents: 40_000 };
		expect(missingInvoiceCents(source, 0)).toBe(40_000);
		expect(missingInvoiceCents(source, 10_000)).toBe(30_000);
		expect(missingInvoiceCents(source, 50_000)).toBe(0);
	});

	it("is nothing for what has no invoice", () => {
		expect(missingInvoiceCents({ hasInvoice: false, amountCents: 40_000 }, 0)).toBe(0);
	});
});
