import { describe, expect, it } from "vitest";
import { cashFlowSearch, yearToLoad } from "./-cash-flow-search.ts";

describe("cashFlowSearch", () => {
	it("keeps what it knows and drops the rest", () => {
		expect(cashFlowSearch({ year: "2027", view: "all", month: "2027-03" })).toEqual({
			year: 2027,
			view: "all",
			month: "2027-03",
		});
		expect(cashFlowSearch({ year: "1999", view: "x", month: "2027-3" })).toEqual({
			year: undefined,
			view: undefined,
			month: undefined,
		});
	});
});

describe("yearToLoad", () => {
	it("follows the month first", () => {
		expect(yearToLoad({ year: 2026, month: "2027-03" })).toBe(2027);
		expect(yearToLoad({ year: 2026 })).toBe(2026);
		expect(yearToLoad({})).toBeUndefined();
	});
});
