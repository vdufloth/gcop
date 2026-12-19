import { describe, expect, it } from "vitest";
import { receiptBreakdown, settlement } from "./entry.ts";
import {
	billedToMatches,
	entryTotals,
	receiptTotals,
	totalsByMethod,
} from "./totals.ts";

describe("entryTotals", () => {
	it("sums open balances and overpayments apart", () => {
		const entries = [
			{ amountCents: 10_000, settlement: settlement(10_000, 4000) },
			{ amountCents: 10_000, settlement: settlement(10_000, 13_000) },
			{ amountCents: 5000, settlement: settlement(5000, 0) },
		];
		expect(entryTotals(entries)).toEqual({
			count: 3,
			billedCents: 25_000,
			receivedCents: 17_000,
			openCents: 11_000,
			overpaidCents: 3000,
		});
	});

	it("is all zeros for an empty list", () => {
		expect(entryTotals([])).toMatchObject({ count: 0, openCents: 0, overpaidCents: 0 });
	});
});

describe("receiptTotals", () => {
	it("adds the breakdowns already rounded on each receipt", () => {
		const terms = { hasInvoice: true, taxRateBps: 600, commissionRateBps: 0 };
		const receipts = [3333, 3333, 3333].map((amountCents) => ({
			amountCents,
			breakdown: receiptBreakdown(terms, amountCents),
		}));
		expect(receiptTotals(receipts)).toEqual({
			count: 3,
			receivedCents: 9999,
			taxCents: 600,
			commissionCents: 0,
			profitCents: 9399,
		});
	});
});

describe("totalsByMethod", () => {
	it("groups by payment method, largest first, with the ones without a method", () => {
		const pix = { paymentMethodId: "m1", paymentMethodName: "Pix" };
		const none = { paymentMethodId: null, paymentMethodName: null };
		const totals = totalsByMethod([
			{ amountCents: 1000, ...none },
			{ amountCents: 2000, ...pix },
			{ amountCents: 3000, ...pix },
		]);
		expect(totals).toEqual([
			{ ...pix, count: 2, receivedCents: 5000 },
			{ ...none, count: 1, receivedCents: 1000 },
		]);
	});
});

describe("billedToMatches", () => {
	const patient = { patientName: "João d'Ávila", payerName: null };
	const payer = { patientName: null, payerName: "Prefeitura Exemplo" };

	it("ignores case, accents and punctuation", () => {
		expect(billedToMatches(patient, "JOAO D AVI")).toBe(true);
		expect(billedToMatches(payer, "prefeit")).toBe(true);
		expect(billedToMatches(patient, "prefeit")).toBe(false);
	});

	it("matches everything for an empty search", () => {
		expect(billedToMatches(patient, "  ")).toBe(true);
	});
});
