import { describe, expect, it } from "vitest";
import type { GuardianDetails } from "../../../../core/domain/guardian.ts";
import {
	blockTitles,
	contactBlock,
	fieldIds,
	fieldNames,
	guardianBlocks,
	isBlockWritten,
	isContactBlank,
	registrationOf,
} from "./-registration-draft.ts";

function guardian(details: Partial<GuardianDetails>): GuardianDetails {
	return {
		relationship: "unknown",
		name: "Responsável Teste",
		profession: null,
		workplace: null,
		cpf: null,
		phone: null,
		email: null,
		isContact: false,
		...details,
	};
}

const titles = (blocks: ReturnType<typeof guardianBlocks>) =>
	blocks.map((block) => [block.key, block.relationship, block.guardian?.name]);

describe("guardianBlocks", () => {
	it("always offers the mother and the father", () => {
		const blocks = guardianBlocks([]);
		expect(titles(blocks)).toEqual([
			["mother", "mother", undefined],
			["father", "father", undefined],
		]);
		expect(contactBlock(blocks)).toBe("mother");
	});

	it("puts a guardian of unknown relationship first and the others last", () => {
		const blocks = guardianBlocks([
			guardian({ relationship: "father", name: "Pai Teste" }),
			guardian({ relationship: "aunt", name: "Tia Teste" }),
			guardian({ name: "Responsável Antigo", isContact: true }),
		]);
		expect(titles(blocks)).toEqual([
			["registered1", "unknown", "Responsável Antigo"],
			["mother", "mother", undefined],
			["father", "father", "Pai Teste"],
			["registered0", "aunt", "Tia Teste"],
		]);
		expect(contactBlock(blocks)).toBe("registered1");
	});

	it("keeps a second mother in a block of her own", () => {
		const blocks = guardianBlocks([
			guardian({ relationship: "mother", name: "Mãe Um" }),
			guardian({ relationship: "mother", name: "Mãe Dois", isContact: true }),
		]);
		expect(titles(blocks)).toEqual([
			["mother", "mother", "Mãe Um"],
			["father", "father", undefined],
			["registered0", "mother", "Mãe Dois"],
		]);
		expect(contactBlock(blocks)).toBe("registered0");
	});
});

describe("registrationOf", () => {
	it("reads the relationship from the select, except in the fixed blocks", () => {
		const blocks = guardianBlocks([guardian({ isContact: true })]);
		const form = new FormData();
		form.set("name", "Paciente Teste");
		form.set("registered0.relationship", "grandmother");
		form.set("registered0.name", "Avó Teste");
		form.set("father.phone", "(11) 98765-4321");
		const input = registrationOf(form, blocks, "father");
		expect(input).toMatchObject({ name: "Paciente Teste", sex: "", cpf: "" });
		expect(
			input.guardians.map(({ relationship, name, phone, isContact }) => [
				relationship,
				name,
				phone,
				isContact,
			]),
		).toEqual([
			["grandmother", "Avó Teste", "", false],
			["mother", "", "", false],
			["father", "", "(11) 98765-4321", true],
		]);
	});
});

describe("isContactBlank", () => {
	const filled = guardian({ relationship: "mother" });
	const blank = guardian({ relationship: "father", name: "  " });

	it("tells a blank contact when another guardian is filled in", () => {
		expect(isContactBlank([filled, { ...blank, isContact: true }])).toBe(true);
	});

	it("accepts a filled contact, and a form with no guardian at all", () => {
		expect(isContactBlank([{ ...filled, isContact: true }, blank])).toBe(false);
		expect(isContactBlank([{ ...blank, isContact: true }, blank])).toBe(false);
	});
});

describe("fieldIds", () => {
	it("follows the order the guardians are sent in", () => {
		const blocks = guardianBlocks([guardian({ relationship: "unknown" })]);
		const ids = fieldIds(blocks);
		expect(ids["guardians.0.phone"]).toBe("guardian-registered0-phone");
		expect(ids["guardians.1.cpf"]).toBe("guardian-mother-cpf");
		expect(ids["guardians.3.cpf"]).toBeUndefined();
		expect(ids.birthDate).toBe("patient-birth-date");
	});
});

describe("what the blocks and their fields are called", () => {
	const aunt = guardian({ relationship: "aunt", name: "Tia Teste" });

	it("numbers the other guardians only when there is more than one", () => {
		expect(blockTitles(guardianBlocks([aunt]))).toEqual({
			mother: "Mãe",
			father: "Pai",
			registered0: "Outro responsável",
		});
		// In the order of the screen: the one without a relationship comes first.
		expect(blockTitles(guardianBlocks([aunt, guardian({})]))).toEqual({
			registered1: "Outro responsável 1",
			mother: "Mãe",
			father: "Pai",
			registered0: "Outro responsável 2",
		});
	});

	it("says whose each field is, and names every field the server may refuse", () => {
		const blocks = guardianBlocks([aunt]);
		const names = fieldNames(blocks);
		expect(names["guardian-registered0-phone"]).toBe("Outro responsável, Celular");
		expect(names["patient-birth-date"]).toBe("Paciente, Data de nascimento");
		expect(Object.keys(names).sort()).toEqual(Object.values(fieldIds(blocks)).sort());
	});

	it("tells a block with something typed from one with only the relationship", () => {
		const form = new FormData();
		form.set("added1.relationship", "aunt");
		form.set("added1.name", "  ");
		expect(isBlockWritten(form, "added1")).toBe(false);
		form.set("added1.email", "tia@");
		expect(isBlockWritten(form, "added1")).toBe(true);
	});
});
