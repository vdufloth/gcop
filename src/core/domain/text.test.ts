import { describe, expect, it } from "vitest";
import { searchKey } from "./text.ts";

describe("searchKey", () => {
	it("ignores case, accents, punctuation and extra spaces", () => {
		expect(searchKey("  João  d'Ávila ")).toBe("joao d avila");
		expect(searchKey("CONCEIÇÃO")).toBe("conceicao");
		expect(searchKey("Paciente-Teste 2")).toBe("paciente teste 2");
	});

	it("leaves no SQL wildcard in the result", () => {
		expect(searchKey("100%_a")).toBe("100 a");
		expect(searchKey("%")).toBe("");
	});
});
