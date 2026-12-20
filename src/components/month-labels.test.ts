import { describe, expect, it } from "vitest";
import {
	monthName,
	shortMonth,
	shortMonthYear,
	yearFromSearch,
} from "./month-labels.ts";

describe("month labels", () => {
	it("names a month without the year", () => {
		expect(monthName("2027-03")).toBe("Março");
		expect(shortMonth("2027-12")).toBe("Dez");
		expect(shortMonthYear("2027-01")).toBe("jan/27");
	});
});

describe("yearFromSearch", () => {
	it("reads a year of the range, as number or text", () => {
		expect(yearFromSearch({ year: 2027 })).toBe(2027);
		expect(yearFromSearch({ year: "2099" })).toBe(2099);
	});

	it("ignores what is not a year of the range", () => {
		for (const year of [undefined, "", "abc", 1999, 2100, 2027.5, null]) {
			expect(yearFromSearch({ year }), String(year)).toBeUndefined();
		}
	});
});
