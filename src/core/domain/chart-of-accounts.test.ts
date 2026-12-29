import { describe, expect, it } from "vitest";
import { DEFAULT_CHART, kindByCategory } from "./chart-of-accounts.ts";
import { searchKey } from "./text.ts";

describe("DEFAULT_CHART", () => {
	it("has unique names (the database refuses repeated ones)", () => {
		const groups = DEFAULT_CHART.map((group) => searchKey(group.name));
		const categories = DEFAULT_CHART.flatMap((group) =>
			group.categories.map(searchKey),
		);
		expect(new Set(groups).size).toBe(groups.length);
		expect(new Set(categories).size).toBe(categories.length);
	});
});

describe("kindByCategory", () => {
	it("answers the kind of the category's group", () => {
		const kindOf = kindByCategory(
			[
				{ id: "g1", kind: "result" },
				{ id: "g2", kind: "cash_only" },
			],
			[
				{ id: "c1", groupId: "g1" },
				{ id: "c2", groupId: "g2" },
			],
		);
		expect(kindOf("c1")).toBe("result");
		expect(kindOf("c2")).toBe("cash_only");
		expect(kindOf("c3")).toBeUndefined();
	});
});
