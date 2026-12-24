import { describe, expect, it } from "vitest";
import { formatZipCode, normalizeZipCode } from "./zip-code.ts";

describe("zip code", () => {
	it("stores 8 digits and shows them with the hyphen", () => {
		expect(normalizeZipCode("01310-100")).toBe("01310100");
		expect(normalizeZipCode("01310100")).toBe("01310100");
		expect(formatZipCode("01310100")).toBe("01310-100");
	});

	it("refuses any other count of digits", () => {
		for (const bad of ["", "0131010", "013101000", "abc"]) {
			expect(normalizeZipCode(bad), bad).toBeNull();
		}
		expect(formatZipCode("013")).toBe("013");
	});
});
