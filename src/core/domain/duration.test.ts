import { describe, expect, it } from "vitest";
import { formatHours, hoursInputValue, parseHours } from "./duration.ts";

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
