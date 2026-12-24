import { describe, expect, it } from "vitest";
import { filledGuardians, type GuardianDetails } from "./guardian.ts";

function guardian(details: Partial<GuardianDetails>): GuardianDetails {
	return {
		relationship: "mother",
		name: null,
		profession: null,
		workplace: null,
		cpf: null,
		phone: null,
		email: null,
		isContact: false,
		...details,
	};
}

const contacts = (guardians: GuardianDetails[]) =>
	guardians.map(({ relationship, isContact }) => [relationship, isContact]);

describe("filledGuardians", () => {
	it("drops blank blocks, even the one marked as the contact", () => {
		const kept = filledGuardians([
			guardian({ isContact: true }),
			guardian({ relationship: "father", name: "Pai Teste" }),
		]);
		expect(contacts(kept)).toEqual([["father", true]]);
	});

	it("keeps the marked contact and the order", () => {
		const kept = filledGuardians([
			guardian({ name: "Mãe Teste" }),
			guardian({ relationship: "father", phone: "11987654321", isContact: true }),
			guardian({ relationship: "aunt", name: "Tia Teste" }),
		]);
		expect(contacts(kept)).toEqual([
			["mother", false],
			["father", true],
			["aunt", false],
		]);
	});

	it("makes the first one the contact when none is marked", () => {
		const kept = filledGuardians([
			guardian({ email: "mae@example.com" }),
			guardian({ relationship: "father", name: "Pai Teste" }),
		]);
		expect(contacts(kept)).toEqual([
			["mother", true],
			["father", false],
		]);
	});

	it("answers none for only blank blocks", () => {
		expect(filledGuardians([guardian({ isContact: true })])).toEqual([]);
	});
});
