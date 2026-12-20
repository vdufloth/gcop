import { describe, expect, it } from "vitest";
import { charCount } from "./char-count.ts";

describe("charCount", () => {
	it("says nothing well below the limit", () => {
		expect(charCount(0, 120)).toBeNull();
		expect(charCount(95, 120)).toBeNull();
	});

	it("counts near the limit and at it", () => {
		expect(charCount(96, 120)).toEqual({ text: "96 de 120 caracteres", over: false });
		expect(charCount(60, 60)).toEqual({ text: "60 de 60 caracteres", over: false });
	});

	it("asks to shorten past the limit", () => {
		expect(charCount(130, 120)).toEqual({
			text: "130 de 120 caracteres: encurte o texto em 10.",
			over: true,
		});
	});
});
