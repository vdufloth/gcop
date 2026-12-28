import { describe, expect, it } from "vitest";
import {
	clampMonth,
	MONTH_RANGE,
	monthChoices,
	monthsAround,
	stepMonth,
	withMonthNumber,
	withYear,
	yearChoices,
} from "./month-search.ts";

const RANGE = { first: "2026-11", last: "2027-02" };

describe("month field choices", () => {
	it("lists the twelve months in Portuguese, disabling those outside the range", () => {
		const choices = monthChoices(2027, RANGE);
		expect(choices.map((choice) => choice.label)).toEqual([
			"Janeiro",
			"Fevereiro",
			"Março",
			"Abril",
			"Maio",
			"Junho",
			"Julho",
			"Agosto",
			"Setembro",
			"Outubro",
			"Novembro",
			"Dezembro",
		]);
		expect(choices.filter((choice) => !choice.disabled).map((c) => c.value)).toEqual([
			"01",
			"02",
		]);
	});

	it("lists the years of the range, 2000 to 2099 for the whole app", () => {
		expect(yearChoices(RANGE)).toEqual([2026, 2027]);
		const all = yearChoices(MONTH_RANGE);
		expect(all[0]).toBe(2000);
		expect(all.at(-1)).toBe(2099);
		expect(all).toHaveLength(100);
	});

	it("keeps the month when the year changes, and the year when the month does", () => {
		expect(withYear("2027-03", 2030, MONTH_RANGE)).toBe("2030-03");
		expect(withMonthNumber("2027-03", "11", MONTH_RANGE)).toBe("2027-11");
	});

	it("moves a choice outside the range to its nearest end", () => {
		expect(withYear("2027-01", 2026, RANGE)).toBe("2026-11");
		expect(withMonthNumber("2027-01", "06", RANGE)).toBe("2027-02");
		expect(clampMonth("2099-12", RANGE)).toBe("2027-02");
	});
});

describe("monthsAround", () => {
	it("goes from last year to ten years ahead, reaching an earlier or later month", () => {
		expect(monthsAround("2027-03")).toEqual({ first: "2026-01", last: "2037-12" });
		expect(monthsAround("2027-03", "2024-06").first).toBe("2024-01");
		expect(monthsAround("2027-03", "2040-06").last).toBe("2040-12");
		expect(monthsAround("2095-03").last).toBe("2099-12");
	});

	it("keeps in the list the year of a month chosen before, outside the range", () => {
		expect(yearChoices(RANGE, "2024-05")).toEqual([2024, 2026, 2027]);
		expect(yearChoices(RANGE, "2027-01")).toEqual([2026, 2027]);
	});
});

describe("stepMonth", () => {
	it("crosses years and stops at the ends of the app's range", () => {
		expect(stepMonth("2027-01", -1)).toBe("2026-12");
		expect(stepMonth("2000-01", -1)).toBe("2000-01");
		expect(stepMonth("2099-12", 1)).toBe("2099-12");
	});
});
