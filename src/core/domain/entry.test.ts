import { describe, expect, it } from "vitest";
import { forecast, receiptBreakdown, settlement } from "./entry.ts";

const base = {
	amountCents: 40_000,
	hasInvoice: true,
	taxRateBps: 600,
	commissionRateBps: 4000,
	materialCents: 0,
};

describe("forecast", () => {
	it("deducts tax, commission and material", () => {
		expect(forecast({ ...base, materialCents: 5000 })).toEqual({
			taxCents: 2400,
			commissionCents: 16_000,
			transferCents: 21_000,
			profitCents: 16_600,
		});
	});

	it("has no tax without an invoice", () => {
		expect(forecast({ ...base, hasInvoice: false }).taxCents).toBe(0);
	});

	it("charges commission on the gross amount, not net of tax", () => {
		expect(forecast(base).commissionCents).toBe(16_000);
	});

	it("has no commission without a partner", () => {
		const result = forecast({ ...base, commissionRateBps: 0 });
		expect(result.commissionCents).toBe(0);
		expect(result.profitCents).toBe(37_600);
	});
});

describe("settlement", () => {
	it("is open with nothing received", () => {
		expect(settlement(40_000, 0)).toEqual({
			receivedCents: 0,
			openCents: 40_000,
			status: "open",
		});
	});

	it("is partial while a balance remains", () => {
		expect(settlement(40_000, 15_000).status).toBe("partial");
	});

	it("is paid when fully or over paid", () => {
		expect(settlement(40_000, 40_000).status).toBe("paid");
		expect(settlement(40_000, 41_000)).toMatchObject({
			openCents: -1000,
			status: "paid",
		});
	});
});

describe("receiptBreakdown", () => {
	it("applies tax and commission to the amount received", () => {
		expect(receiptBreakdown(base, 40_000)).toEqual({
			taxCents: 2400,
			commissionCents: 16_000,
			profitCents: 21_600,
		});
	});

	it("handles installments independently", () => {
		expect(receiptBreakdown({ ...base, hasInvoice: false }, 29_000)).toEqual({
			taxCents: 0,
			commissionCents: 11_600,
			profitCents: 17_400,
		});
	});
});
