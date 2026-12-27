import { describe, expect, it } from "vitest";
import { settlement } from "./appointment.ts";
import {
	appointmentTotals,
	nameMatches,
	receiptTotals,
	totalsByMethod,
} from "./totals.ts";

describe("appointmentTotals", () => {
	it("sums open balances and overpayments apart", () => {
		const appointments = [
			{ amountCents: 10_000, settlement: settlement(10_000, 4000) },
			{ amountCents: 10_000, settlement: settlement(10_000, 13_000) },
			{ amountCents: 5000, settlement: settlement(5000, 0) },
		];
		expect(appointmentTotals(appointments)).toEqual({
			count: 3,
			billedCents: 25_000,
			receivedCents: 17_000,
			openCents: 11_000,
			overpaidCents: 3000,
		});
	});

	it("is all zeros for an empty list", () => {
		expect(appointmentTotals([])).toMatchObject({
			count: 0,
			openCents: 0,
			overpaidCents: 0,
		});
	});
});

describe("receiptTotals", () => {
	it("adds the commissions already rounded on each receipt", () => {
		const receipts = [3333, 3333, 3333].map((amountCents) => ({
			amountCents,
			commissionCents: 1111,
		}));
		expect(receiptTotals(receipts)).toEqual({
			count: 3,
			receivedCents: 9999,
			commissionCents: 3333,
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

describe("nameMatches", () => {
	it("ignores case, accents and punctuation", () => {
		expect(nameMatches("João d'Ávila", "JOAO D AVI")).toBe(true);
		expect(nameMatches("João d'Ávila", "prefeit")).toBe(false);
	});

	it("matches everything for an empty search", () => {
		expect(nameMatches("João d'Ávila", "  ")).toBe(true);
	});
});
