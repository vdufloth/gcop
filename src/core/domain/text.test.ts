import { describe, expect, it } from "vitest";
import { avatarInitials, compareNames, counted, excerpt, searchKey } from "./text.ts";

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

describe("compareNames", () => {
	it("orders names ignoring accents and case", () => {
		const names = ["Zeca", "bruno", "Ágata", "ana"];
		expect(names.sort(compareNames)).toEqual(["Ágata", "ana", "bruno", "Zeca"]);
	});

	it("orders numbers inside names by value", () => {
		expect(["Sala 10", "Sala 2"].sort(compareNames)).toEqual(["Sala 2", "Sala 10"]);
	});
});

describe("counted", () => {
	it("uses the singular only for one", () => {
		expect(counted(1, "atendimento", "atendimentos")).toBe("1 atendimento");
		expect(counted(0, "atendimento", "atendimentos")).toBe("0 atendimentos");
		expect(counted(2, "retorno", "retornos")).toBe("2 retornos");
	});
});

describe("excerpt", () => {
	it("keeps a short text, on one line", () => {
		expect(excerpt(" Restauração do 75.\nBoa colaboração. ")).toBe(
			"Restauração do 75. Boa colaboração.",
		);
	});

	it("cuts a long one between words, or a word that is too long", () => {
		expect(excerpt("um dois três", 8)).toBe("um dois…");
		expect(excerpt("um dois três", 7)).toBe("um dois…");
		expect(excerpt("abcdefghij", 5)).toBe("abcde…");
	});
});

describe("avatarInitials", () => {
	it("takes the first and the last name", () => {
		expect(avatarInitials("Usuária Teste")).toBe("UT");
		expect(avatarInitials("  élida da  silva exemplo ")).toBe("ÉE");
	});

	it("takes one letter of a single name, and none of an empty one", () => {
		expect(avatarInitials("Teste")).toBe("T");
		expect(avatarInitials(" ")).toBe("");
	});
});
