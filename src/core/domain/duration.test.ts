import { describe, expect, it } from "vitest";
import {
	formatHours,
	hoursInputValue,
	MAX_DURATION_MINUTES,
	parseHours,
} from "./duration.ts";

describe("duration", () => {
	it("parses hours typed in pt-BR into minutes", () => {
		expect(parseHours("20")).toBe(1200);
		expect(parseHours("1,5")).toBe(90);
		expect(parseHours(" 0.25 h ")).toBe(15);
	});

	it("rejects what is not a positive duration", () => {
		expect(parseHours("")).toBeNull();
		expect(parseHours("0")).toBeNull();
		expect(parseHours("-2")).toBeNull();
		expect(parseHours("duas")).toBeNull();
	});

	it("shows minutes as hours", () => {
		expect(hoursInputValue(90)).toBe("1,5");
		expect(hoursInputValue(1200)).toBe("20");
		expect(formatHours(1200)).toBe("20 h");
	});
});

describe("parseHours: hours and minutes, and the limit", () => {
	it("accepts 1:30 as well as 1,5", () => {
		expect(parseHours("1:30")).toBe(90);
		expect(parseHours("0:45")).toBe(45);
		expect(parseHours("20:00 h")).toBe(1200);
	});

	it("rejects malformed clock times", () => {
		expect(parseHours("1:60")).toBeNull();
		expect(parseHours("1:5")).toBeNull();
		expect(parseHours("0:00")).toBeNull();
		expect(parseHours("1:30:00")).toBeNull();
	});

	it("stops at 24 hours × 31 days", () => {
		expect(parseHours("744")).toBe(MAX_DURATION_MINUTES);
		expect(parseHours("744:00")).toBe(MAX_DURATION_MINUTES);
		expect(parseHours("744,5")).toBeNull();
		expect(parseHours("99999")).toBeNull();
	});
});
