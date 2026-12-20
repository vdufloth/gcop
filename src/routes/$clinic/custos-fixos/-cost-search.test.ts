import { describe, expect, it } from "vitest";
import { fixedCostsSearch, yearToLoad } from "./-cost-search.ts";

describe("fixedCostsSearch", () => {
	it("reads a year and a month, or nothing", () => {
		expect(fixedCostsSearch({ year: 2026 })).toEqual({ year: 2026, month: undefined });
		expect(fixedCostsSearch({ month: "2026-11" })).toEqual({
			year: undefined,
			month: "2026-11",
		});
		expect(fixedCostsSearch({})).toEqual({ year: undefined, month: undefined });
	});

	it("drops a month that is malformed or outside the years the app works with", () => {
		expect(fixedCostsSearch({ year: 2027, month: "0001-01" })).toEqual({
			year: 2027,
			month: undefined,
		});
		expect(fixedCostsSearch({ month: "março" })).toEqual({
			year: undefined,
			month: undefined,
		});
	});
});

describe("yearToLoad", () => {
	it("lets a month name its own year, whatever year came with it", () => {
		expect(yearToLoad({ month: "2026-11" })).toBe(2026);
		expect(yearToLoad({ year: 2025, month: "2026-11" })).toBe(2026);
	});

	it("takes the year when there is no month, or leaves it to the current year", () => {
		expect(yearToLoad({ year: 2025 })).toBe(2025);
		expect(yearToLoad({})).toBeUndefined();
	});
});
