import { describe, expect, it } from "vitest";
import { type FixedCost, fixedCostFor, totalFixedCosts } from "./fixed-cost.ts";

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
