import { describe, expect, it } from "vitest";
import { followKey, nextShown, ROWS_PER_STEP } from "./progressive-rows.ts";

describe("nextShown", () => {
	it("adds one step at a time", () => {
		expect(ROWS_PER_STEP).toBe(50);
		expect(nextShown(50, 120)).toBe(100);
		expect(nextShown(100, 120)).toBe(120);
	});

	it("never goes past the list", () => {
		expect(nextShown(120, 120)).toBe(120);
		expect(nextShown(50, 60)).toBe(60);
	});

	it("never drops below one step, even when the list got shorter", () => {
		expect(nextShown(100, 10)).toBe(50);
		expect(nextShown(0, 0)).toBe(50);
	});

	it("takes another step size", () => {
		expect(nextShown(10, 100, 10)).toBe(20);
	});
});

describe("followKey", () => {
	it("keeps what was shown for the same list", () => {
		const state = { key: "2027-03", shown: 100 };
		expect(followKey(state, "2027-03")).toBe(state);
	});

	it("takes back as many rows as a list was left with", () => {
		const april = { key: "2027-04", shown: 50 };
		expect(followKey(april, "2027-03", 150)).toEqual({ key: "2027-03", shown: 150 });
		// Not for the list already on screen.
		expect(followKey(april, "2027-04", 150)).toBe(april);
	});

	it("starts over on another list, and again on coming back", () => {
		const march = { key: "2027-03", shown: 100 };
		const february = followKey(march, "2027-02");
		expect(february).toEqual({ key: "2027-02", shown: ROWS_PER_STEP });
		expect(followKey(february, "2027-03")).toEqual({
			key: "2027-03",
			shown: ROWS_PER_STEP,
		});
	});
});
