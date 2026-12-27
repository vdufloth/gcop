import { describe, expect, it } from "vitest";
import {
	appointmentConcerns,
	concernsKey,
	mustConfirm,
	receiptConcerns,
} from "./confirmation.ts";

const today = "2027-03-15";

describe("receiptConcerns", () => {
	const receipt = { balanceCents: 10_000, amountCents: 10_000, date: today, today };

	it("has nothing to say about a receipt that fits the balance", () => {
		expect(receiptConcerns(receipt)).toEqual([]);
	});

	it("warns about what goes over the balance", () => {
		expect(receiptConcerns({ ...receipt, amountCents: 12_000 })).toEqual([
			{ kind: "overpayment", excessCents: 2000, balanceCents: 10_000 },
		]);
	});

	it("treats an already overpaid appointment as having no balance", () => {
		expect(
			receiptConcerns({ ...receipt, balanceCents: -500, amountCents: 100 }),
		).toEqual([{ kind: "overpayment", excessCents: 100, balanceCents: 0 }]);
	});

	it("warns about a date more than a year from today, either way", () => {
		expect(receiptConcerns({ ...receipt, date: "2026-03-15" })).toEqual([]);
		expect(receiptConcerns({ ...receipt, date: "2028-03-15" })).toEqual([]);
		expect(receiptConcerns({ ...receipt, date: "2026-03-14" })).toEqual([
			{ kind: "far-date", date: "2026-03-14" },
		]);
		expect(receiptConcerns({ ...receipt, date: "2028-03-16" })).toEqual([
			{ kind: "far-date", date: "2028-03-16" },
		]);
	});
});

describe("appointmentConcerns", () => {
	const appointment = {
		amountCents: 40_000,
		receivedCents: 30_000,
		date: today,
		today,
	};

	it("has nothing to say while the amount covers what was received", () => {
		expect(appointmentConcerns(appointment)).toEqual([]);
		expect(appointmentConcerns({ ...appointment, amountCents: 30_000 })).toEqual([]);
	});

	it("warns when the amount goes below what was received", () => {
		expect(
			appointmentConcerns({ ...appointment, amountCents: 25_000, date: "2030-01-01" }),
		).toEqual([
			{ kind: "overpayment", excessCents: 5000, balanceCents: 0 },
			{ kind: "far-date", date: "2030-01-01" },
		]);
	});
});

describe("mustConfirm", () => {
	const concerns = receiptConcerns({
		balanceCents: 10_000,
		amountCents: 12_000,
		date: today,
		today,
	});

	it("never asks when there is nothing to warn about", () => {
		expect(mustConfirm([], null)).toBe(false);
		expect(mustConfirm([], "overpayment:2000")).toBe(false);
		expect(concernsKey([])).toBeNull();
	});

	it("asks the first time and lets the same thing through the second", () => {
		expect(mustConfirm(concerns, null)).toBe(true);
		expect(mustConfirm(concerns, concernsKey(concerns))).toBe(false);
	});

	it("asks again when what was confirmed is not what is being saved", () => {
		const confirmed = concernsKey(concerns);
		const more = receiptConcerns({
			balanceCents: 10_000,
			amountCents: 13_000,
			date: today,
			today,
		});
		expect(mustConfirm(more, confirmed)).toBe(true);
		const alsoFar = receiptConcerns({
			balanceCents: 10_000,
			amountCents: 12_000,
			date: "2031-01-01",
			today,
		});
		expect(mustConfirm(alsoFar, confirmed)).toBe(true);
	});

	describe("dates the save refuses anyway", () => {
		it("are not asked about: the refusal has its own message", () => {
			const input = { amountCents: 100, receivedCents: 0, today: "2027-03-15" };
			expect(appointmentConcerns({ ...input, date: "1999-12-31" })).toEqual([]);
			expect(appointmentConcerns({ ...input, date: "2032-03-16" })).toEqual([]);
			expect(appointmentConcerns({ ...input, date: "2032-03-15" })).toHaveLength(1);
		});
	});
});
