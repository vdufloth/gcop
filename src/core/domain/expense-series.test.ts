import { describe, expect, it } from "vitest";
import { dueDateIn, seriesHorizon, seriesMonthsBetween } from "./expense-series.ts";

describe("dueDateIn", () => {
	it("falls on the day, or on the last day of a shorter month", () => {
		expect(dueDateIn("2027-03", 10)).toBe("2027-03-10");
		expect(dueDateIn("2027-02", 31)).toBe("2027-02-28");
		expect(dueDateIn("2028-02", 30)).toBe("2028-02-29");
		expect(dueDateIn("2027-04", 31)).toBe("2027-04-30");
	});
});

describe("seriesHorizon", () => {
	it("is December of next year", () => {
		expect(seriesHorizon("2027-03")).toBe("2028-12");
		expect(seriesHorizon("2026-12")).toBe("2027-12");
	});
});

describe("seriesMonthsBetween", () => {
	const period = { startMonth: "2027-01", endMonth: "2027-04" };

	it("goes from the start, or after `after`, to the end or `until`", () => {
		expect(seriesMonthsBetween(period, null, "2027-12")).toEqual([
			"2027-01",
			"2027-02",
			"2027-03",
			"2027-04",
		]);
		expect(seriesMonthsBetween(period, "2027-02", "2027-12")).toEqual([
			"2027-03",
			"2027-04",
		]);
		expect(seriesMonthsBetween(period, null, "2027-02")).toEqual([
			"2027-01",
			"2027-02",
		]);
	});

	it("is empty when nothing is left", () => {
		expect(seriesMonthsBetween(period, "2027-04", "2027-12")).toEqual([]);
		expect(
			seriesMonthsBetween({ startMonth: "2027-05", endMonth: null }, null, "2027-04"),
		).toEqual([]);
	});

	it("starts at the start when `after` is before it", () => {
		expect(seriesMonthsBetween(period, "2026-06", "2027-01")).toEqual(["2027-01"]);
	});
});
