import { describe, expect, it } from "vitest";
import { formatCpf, normalizeCpf } from "./cpf.ts";

describe("normalizeCpf", () => {
	it("keeps the digits of a valid number, with or without punctuation", () => {
		expect(normalizeCpf("529.982.247-25")).toBe("52998224725");
		expect(normalizeCpf(" 52998224725 ")).toBe("52998224725");
		// A check digit that works out to 10 is written 0.
		expect(normalizeCpf("123.456.789-09")).toBe("12345678909");
	});

	it("refuses wrong check digits, wrong lengths and repeated digits", () => {
		for (const bad of [
			"529.982.247-24",
			"529.982.247-15",
			"5299822472",
			"529982247255",
			"111.111.111-11",
			"000.000.000-00",
			"",
			"abc",
		]) {
			expect(normalizeCpf(bad), bad).toBeNull();
		}
	});
});

describe("formatCpf", () => {
	it("punctuates 11 digits and leaves anything else as it is", () => {
		expect(formatCpf("52998224725")).toBe("529.982.247-25");
		expect(formatCpf("529")).toBe("529");
	});
});
