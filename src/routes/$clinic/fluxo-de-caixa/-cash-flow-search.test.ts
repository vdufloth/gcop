import { describe, expect, it } from "vitest";
import {
	cashFlowSearch,
	isSameCashFlow,
	monthToShow,
	yearToLoad,
} from "./-cash-flow-search.ts";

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

describe("monthToShow and isSameCashFlow", () => {
	const CURRENT = "2027-03";

	it("opens on the month asked, the current one, or January of another year", () => {
		expect(monthToShow({ month: "2026-05" }, CURRENT)).toBe("2026-05");
		expect(monthToShow({}, CURRENT)).toBe("2027-03");
		expect(monthToShow({ year: 2027 }, CURRENT)).toBe("2027-03");
		expect(monthToShow({ year: 2026 }, CURRENT)).toBe("2026-01");
	});

	it("knows two addresses of the same screen", () => {
		const same = (one: object, other: object) => isSameCashFlow(one, other, CURRENT);
		expect(same({ year: 2027 }, { month: "2027-03" })).toBe(true);
		expect(same({ year: 2027 }, { month: "2027-04" })).toBe(false);
		expect(same({ year: 2027 }, { year: 2027, view: "all" })).toBe(false);
	});
});
