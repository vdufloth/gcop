import { describe, expect, it } from "vitest";
import { tabFromSearch } from "./-tabs.ts";

describe("tabFromSearch", () => {
	it("reads a known tab", () => {
		expect(tabFromSearch({ tab: "proximos" })).toBe("proximos");
		expect(tabFromSearch({ tab: "concluidos" })).toBe("concluidos");
	});

	it("leaves the first tab and anything unknown out of the address", () => {
		expect(tabFromSearch({ tab: "atrasados" })).toBeUndefined();
		expect(tabFromSearch({ tab: "x" })).toBeUndefined();
		expect(tabFromSearch({ tab: 3 })).toBeUndefined();
		expect(tabFromSearch({})).toBeUndefined();
	});
});
