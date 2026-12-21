import { describe, expect, it } from "vitest";
import {
	DEFAULT_CHART,
	defaultResultCategory,
	kindByCategory,
	OTHER_EXPENSES,
} from "./chart-of-accounts.ts";
import { searchKey } from "./text.ts";

describe("DEFAULT_CHART", () => {
	it("has unique names (the database refuses repeated ones) and a place for the rest", () => {
		const groups = DEFAULT_CHART.map((group) => searchKey(group.name));
		const categories = DEFAULT_CHART.flatMap((group) =>
			group.categories.map(searchKey),
		);
		expect(new Set(groups).size).toBe(groups.length);
		expect(new Set(categories).size).toBe(categories.length);
		expect(defaultResultCategory(OTHER_EXPENSES)).toBe(OTHER_EXPENSES);
	});
});

describe("defaultResultCategory", () => {
	it("finds a default category of the result, case and accents ignored", () => {
		expect(defaultResultCategory("ALUGUEL E CONDOMINIO")).toBe("Aluguel e condomínio");
	});

	it("never reuses a cash-only category, nor invents one", () => {
		expect(defaultResultCategory("Impostos sobre a receita")).toBeNull();
		expect(defaultResultCategory("Estrutura")).toBeNull();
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
