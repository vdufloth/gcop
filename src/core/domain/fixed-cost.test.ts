import { describe, expect, it } from "vitest";
import {
	type FixedCost,
	fixedCostCell,
	fixedCostFor,
	fixedCostHasHistory,
	isActiveIn,
	totalFixedCosts,
} from "./fixed-cost.ts";

const cost = (partial: Partial<FixedCost>): FixedCost => ({
	id: "c",
	defaultCents: null,
	activeFrom: null,
	activeUntil: null,
	overrides: new Map(),
	...partial,
});

describe("fixed costs", () => {
	it("uses the standard amount", () => {
		expect(fixedCostFor(cost({ defaultCents: 37_500 }), "2027-03")).toBe(37_500);
	});

	it("prefers the amount typed for the month", () => {
		const withOverride = cost({
			defaultCents: 37_500,
			overrides: new Map([["2027-03", 40_000]]),
		});
		expect(fixedCostFor(withOverride, "2027-03")).toBe(40_000);
		expect(fixedCostFor(withOverride, "2027-04")).toBe(37_500);
	});

	it("is zero without a standard amount or override", () => {
		expect(fixedCostFor(cost({}), "2027-03")).toBe(0);
	});

	it("applies the standard amount only while active", () => {
		const bounded = cost({
			defaultCents: 10_000,
			activeFrom: "2027-06",
			activeUntil: "2027-08",
			overrides: new Map([["2027-10", 500]]),
		});
		expect(fixedCostFor(bounded, "2027-05")).toBe(0);
		expect(fixedCostFor(bounded, "2027-06")).toBe(10_000);
		expect(fixedCostFor(bounded, "2027-09")).toBe(0);
		expect(fixedCostFor(bounded, "2027-10")).toBe(500);
	});

	it("totals a month", () => {
		const costs = [cost({ defaultCents: 100 }), cost({ defaultCents: 250 })];
		expect(totalFixedCosts(costs, "2027-01")).toBe(350);
	});
});

describe("fixedCostCell", () => {
	const rent = cost({
		defaultCents: 37_500,
		activeFrom: "2027-02",
		activeUntil: "2027-06",
		overrides: new Map([
			["2027-03", 40_000],
			["2027-09", 1000],
		]),
	});

	it("tells a typed amount from the standard one", () => {
		expect(fixedCostCell(rent, "2027-03")).toEqual({
			amountCents: 40_000,
			source: "override",
		});
		expect(fixedCostCell(rent, "2027-04")).toEqual({
			amountCents: 37_500,
			source: "default",
		});
	});

	it("has nothing outside the active period, unless an amount was typed", () => {
		expect(fixedCostCell(rent, "2027-01")).toEqual({ amountCents: 0, source: "none" });
		expect(fixedCostCell(rent, "2027-07")).toEqual({ amountCents: 0, source: "none" });
		expect(fixedCostCell(rent, "2027-09")).toEqual({
			amountCents: 1000,
			source: "override",
		});
	});

	it("keeps a typed zero as an override", () => {
		const free = cost({ defaultCents: 100, overrides: new Map([["2027-03", 0]]) });
		expect(fixedCostCell(free, "2027-03")).toEqual({
			amountCents: 0,
			source: "override",
		});
	});

	it("includes both ends of the active period", () => {
		expect(isActiveIn(rent, "2027-02")).toBe(true);
		expect(isActiveIn(rent, "2027-06")).toBe(true);
		expect(isActiveIn(cost({}), "1999-01")).toBe(true);
	});
});

describe("fixedCostHasHistory", () => {
	it("is false for an item that starts in the current month or later", () => {
		const fresh = cost({ defaultCents: 100, activeFrom: "2027-03" });
		expect(fixedCostHasHistory(fresh, "2027-03")).toBe(false);
		expect(fixedCostHasHistory(fresh, "2027-02")).toBe(false);
	});

	it("is true once the standard amount counted in a past month", () => {
		const old = cost({ defaultCents: 100, activeFrom: "2027-01" });
		expect(fixedCostHasHistory(old, "2027-03")).toBe(true);
		expect(fixedCostHasHistory(cost({ defaultCents: 100 }), "2027-03")).toBe(true);
	});

	it("is true when an amount was typed for a past month", () => {
		const typed = cost({ overrides: new Map([["2027-02", 0]]) });
		expect(fixedCostHasHistory(typed, "2027-03")).toBe(true);
		expect(fixedCostHasHistory(typed, "2027-02")).toBe(false);
	});

	it("is false for an item that never had a standard amount nor a past override", () => {
		expect(fixedCostHasHistory(cost({}), "2027-03")).toBe(false);
		expect(fixedCostHasHistory(cost({ defaultCents: 0 }), "2027-03")).toBe(false);
		const neverActive = cost({
			defaultCents: 100,
			activeFrom: "2027-02",
			activeUntil: "2027-01",
		});
		expect(fixedCostHasHistory(neverActive, "2027-03")).toBe(false);
	});
});
