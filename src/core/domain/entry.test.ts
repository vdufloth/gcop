import { describe, expect, it } from "vitest";
import {
	commissionRateToFreeze,
	forecast,
	nettedBalanceCents,
	overpaymentCents,
	receiptBreakdown,
	settlement,
} from "./entry.ts";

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
			overpaidCents: 0,
			status: "open",
		});
	});

	it("is partial while a balance remains", () => {
		expect(settlement(40_000, 15_000).status).toBe("partial");
	});

	it("is paid when fully or over paid", () => {
		expect(settlement(40_000, 40_000).status).toBe("paid");
		const overpaid = settlement(40_000, 41_000);
		expect(overpaid).toMatchObject({
			openCents: 0,
			overpaidCents: 1000,
			status: "paid",
		});
		expect(nettedBalanceCents(overpaid)).toBe(-1000);
		expect(nettedBalanceCents(settlement(40_000, 15_000))).toBe(25_000);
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

describe("commissionRateToFreeze", () => {
	const partner = { id: "p1", commissionRateBps: 5000 };

	it("is zero without a partner, even with a typed rate", () => {
		expect(commissionRateToFreeze({ partner: null, overrideBps: 3000 })).toBe(0);
	});

	it("uses the partner's current rate on a new entry", () => {
		expect(commissionRateToFreeze({ partner })).toBe(5000);
	});

	it("keeps the frozen rate while the partner stays the same", () => {
		const previous = { partnerId: "p1", commissionRateBps: 4000 };
		expect(commissionRateToFreeze({ partner, previous })).toBe(4000);
	});

	it("re-freezes the current rate when the partner changes", () => {
		const previous = { partnerId: "p2", commissionRateBps: 4000 };
		expect(commissionRateToFreeze({ partner, previous })).toBe(5000);
		expect(
			commissionRateToFreeze({
				partner,
				previous: { partnerId: null, commissionRateBps: 0 },
			}),
		).toBe(5000);
	});

	it("lets a typed rate win, including 0%", () => {
		const previous = { partnerId: "p1", commissionRateBps: 4000 };
		expect(commissionRateToFreeze({ partner, previous, overrideBps: 3550 })).toBe(3550);
		expect(commissionRateToFreeze({ partner, overrideBps: 0 })).toBe(0);
	});
});

describe("overpaymentCents", () => {
	it("is zero while the receipt fits the balance", () => {
		expect(overpaymentCents(10_000, 10_000)).toBe(0);
		expect(overpaymentCents(10_000, 2500)).toBe(0);
	});

	it("is the excess over the balance", () => {
		expect(overpaymentCents(10_000, 12_000)).toBe(2000);
	});

	it("treats an already overpaid entry as having no balance", () => {
		expect(overpaymentCents(-500, 1000)).toBe(1000);
	});
});
