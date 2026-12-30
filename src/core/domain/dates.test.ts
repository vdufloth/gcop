import { describe, expect, it } from "vitest";
import {
	addDays,
	addMonths,
	addYears,
	clockIn,
	daysBetween,
	formatDate,
	formatLongDate,
	formatMonth,
	isFarFromToday,
	isIsoDate,
	isKnownMonth,
	isRecordDate,
	lastDayOf,
	latestRecordDate,
	monthOf,
	monthsBetween,
	monthsOfYear,
	todayIn,
	weekdayOf,
	yearOf,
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

	it("tells the time of an instant in the clinic's time zone, midnight included", () => {
		const instant = new Date("2027-03-15T17:05:00Z");
		expect(clockIn("America/Sao_Paulo", instant)).toBe("14:05");
		expect(clockIn("America/Manaus", instant)).toBe("13:05");
		expect(clockIn("America/Sao_Paulo", new Date("2027-03-16T03:00:00Z"))).toBe(
			"00:00",
		);
	});
});

describe("formatDate", () => {
	it("shows the date as day/month/year", () => {
		expect(formatDate("2027-03-10")).toBe("10/03/2027");
	});
});

describe("monthsBetween", () => {
	it("counts across years, either way", () => {
		expect(monthsBetween("2026-12", "2027-03")).toBe(3);
		expect(monthsBetween("2027-03", "2026-12")).toBe(-3);
		expect(monthsBetween("2027-03", "2027-03")).toBe(0);
		expect(monthsBetween("2000-01", "2027-03")).toBe(326);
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

describe("record dates", () => {
	it("moves a date by whole years, landing on 28/02 when 29/02 does not exist", () => {
		expect(addYears("2027-03-15", 5)).toBe("2032-03-15");
		expect(addYears("2027-03-15", -1)).toBe("2026-03-15");
		expect(addYears("2028-02-29", 1)).toBe("2029-02-28");
		expect(addYears("2028-02-29", 4)).toBe("2032-02-29");
	});

	it("accepts appointments and receipts from 2000 to five years ahead", () => {
		expect(latestRecordDate("2027-03-15")).toBe("2032-03-15");
		expect(isRecordDate("2000-01-01", "2027-03-15")).toBe(true);
		expect(isRecordDate("1999-12-31", "2027-03-15")).toBe(false);
		expect(isRecordDate("2032-03-15", "2027-03-15")).toBe(true);
		expect(isRecordDate("2032-03-16", "2027-03-15")).toBe(false);
	});

	it("calls a date far when it is more than a year from today", () => {
		expect(isFarFromToday("2027-03-15", "2027-03-15")).toBe(false);
		expect(isFarFromToday("2026-03-15", "2027-03-15")).toBe(false);
		expect(isFarFromToday("2026-03-14", "2027-03-15")).toBe(true);
		expect(isFarFromToday("2028-03-16", "2027-03-15")).toBe(true);
	});
});

describe("weekdayOf and formatLongDate", () => {
	it("name the day of the calendar date, whatever the server's time zone", () => {
		expect(weekdayOf("2027-03-15")).toBe("segunda-feira");
		expect(weekdayOf("2027-03-20")).toBe("sábado");
		expect(weekdayOf("2028-02-29")).toBe("terça-feira");
		expect(formatLongDate("2027-03-01")).toBe("Segunda-feira, 1 de março");
		expect(formatLongDate("2026-12-27")).toBe("Domingo, 27 de dezembro");
	});
});

describe("yearOf, isKnownMonth and addDays", () => {
	it("reads the year of a month or a date", () => {
		expect(yearOf("2027-03")).toBe(2027);
		expect(yearOf("2027-03-15")).toBe(2027);
	});

	it("accepts only months of the years the app works with", () => {
		expect(isKnownMonth("2000-01")).toBe(true);
		expect(isKnownMonth("2099-12")).toBe(true);
		expect(isKnownMonth("0001-01")).toBe(false);
		expect(isKnownMonth("2100-01")).toBe(false);
		expect(isKnownMonth("2027-13")).toBe(false);
	});

	it("moves a date by days across months and years", () => {
		expect(addDays("2027-02-27", 3)).toBe("2027-03-02");
		expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
		expect(addDays("2027-03-15", 0)).toBe("2027-03-15");
	});
});
