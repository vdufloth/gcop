import { describe, expect, it } from "vitest";
import {
	addMonths,
	daysBetween,
	formatDate,
	formatMonth,
	isIsoDate,
	lastDayOf,
	monthOf,
	monthsOfYear,
	todayIn,
} from "./dates.ts";

describe("dates", () => {
	it("validates calendar dates", () => {
		expect(isIsoDate("2027-02-28")).toBe(true);
		expect(isIsoDate("2027-02-30")).toBe(false);
		expect(isIsoDate("27-02-01")).toBe(false);
	});

	it("derives months", () => {
		expect(monthOf("2027-03-15")).toBe("2027-03");
		expect(monthsOfYear(2027)).toHaveLength(12);
		expect(monthsOfYear(2027)[11]).toBe("2027-12");
		expect(lastDayOf("2028-02")).toBe("2028-02-29");
	});

	it("counts days", () => {
		expect(daysBetween("2027-01-01", "2027-01-16")).toBe(15);
		expect(daysBetween("2027-01-16", "2027-01-01")).toBe(-15);
	});

	it("uses the clinic time zone for today", () => {
		// 01:00 UTC is still the previous day in São Paulo (UTC-3).
		const now = new Date("2027-05-10T01:00:00Z");
		expect(todayIn("America/Sao_Paulo", now)).toBe("2027-05-09");
		expect(todayIn("Asia/Tokyo", now)).toBe("2027-05-10");
	});
});

describe("formatDate", () => {
	it("shows the date as day/month/year", () => {
		expect(formatDate("2027-03-10")).toBe("10/03/2027");
	});
});

describe("addMonths and formatMonth", () => {
	it("moves across years in both directions", () => {
		expect(addMonths("2027-01", -1)).toBe("2026-12");
		expect(addMonths("2026-12", 1)).toBe("2027-01");
		expect(addMonths("2027-03", 0)).toBe("2027-03");
		expect(addMonths("2027-03", 22)).toBe("2029-01");
	});

	it("names the month in Portuguese", () => {
		expect(formatMonth("2027-03")).toBe("março de 2027");
		expect(formatMonth("2026-12")).toBe("dezembro de 2026");
	});
});
