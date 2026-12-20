import { describe, expect, it } from "vitest";
import { editDistance, looksLikeSameName, similarNames } from "./similar-names.ts";

describe("editDistance", () => {
	it("counts inserted, removed and swapped letters", () => {
		expect(editDistance("teste", "teste")).toBe(0);
		expect(editDistance("teste", "testi")).toBe(1);
		expect(editDistance("teste", "test")).toBe(1);
		expect(editDistance("", "abc")).toBe(3);
	});
});

describe("looksLikeSameName", () => {
	it("flags a name that is another plus more words", () => {
		expect(looksLikeSameName("paciente", "paciente teste")).toBe(true);
		expect(looksLikeSameName("paciente teste", "paciente")).toBe(true);
		expect(looksLikeSameName("paci", "paciente")).toBe(false);
	});

	it("flags one letter of difference, more only in long names", () => {
		expect(looksLikeSameName("paciente teste", "paciente testi")).toBe(true);
		expect(looksLikeSameName("paciente exemplo", "pasiente exenplo")).toBe(true);
		expect(looksLikeSameName("ana", "ane")).toBe(false);
		expect(looksLikeSameName("paciente um", "paciente dois")).toBe(false);
	});

	it("never flags a name against itself", () => {
		expect(looksLikeSameName("paciente teste", "paciente teste")).toBe(false);
	});
});

describe("similarNames", () => {
	it("lists each alike pair once", () => {
		const names = [
			{ key: "paciente teste" },
			{ key: "outra pessoa" },
			{ key: "paciente" },
		];
		expect(similarNames(names)).toEqual([[names[0], names[2]]]);
	});
});
