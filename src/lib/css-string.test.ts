import { describe, expect, it } from "vitest";
import { cssString } from "./css-string.ts";

describe("cssString", () => {
	it("quotes plain text as it is", () => {
		expect(cssString("Parceira A – março de 2027")).toBe(
			'"Parceira A – março de 2027"',
		);
	});

	it("escapes whatever could end the string or the rule", () => {
		expect(cssString('A"B')).toBe('"A\\22 B"');
		expect(cssString("A\\B")).toBe('"A\\5c B"');
		expect(cssString("A\nB;}")).toBe('"A\\a B\\3b \\7d "');
		expect(cssString("</style>")).toBe('"\\3c \\2f style\\3e "');
	});
});
