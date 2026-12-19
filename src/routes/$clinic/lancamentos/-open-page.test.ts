import { describe, expect, it } from "vitest";
import { OPEN_PAGE, shownCount } from "./-open-page.ts";

describe("shownCount", () => {
	it("is the first page without a valid number", () => {
		expect(shownCount({})).toBe(OPEN_PAGE);
		expect(shownCount({ show: "x" })).toBe(OPEN_PAGE);
		expect(shownCount({ show: -100 })).toBe(OPEN_PAGE);
		expect(shownCount({ show: 12.5 })).toBe(OPEN_PAGE);
	});

	it("keeps whole pages, up to what the server accepts", () => {
		expect(shownCount({ show: "100" })).toBe(100);
		expect(shownCount({ show: 130 })).toBe(100);
		expect(shownCount({ show: 99_999 })).toBe(500);
	});
});
