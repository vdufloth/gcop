import { describe, expect, it } from "vitest";
import { patientListDetails, toggledMessage } from "./-patient-labels.ts";

describe("toggledMessage", () => {
	it("says what happened to the patient", () => {
		expect(toggledMessage(true, 0)).toBe("Paciente reativado.");
		expect(toggledMessage(false, 0)).toBe("Paciente desativado.");
	});

	it("says how many follow-ups were closed along", () => {
		expect(toggledMessage(false, 1)).toBe(
			"Paciente desativado. 1 retorno marcado como “Desistiu”.",
		);
		expect(toggledMessage(false, 2)).toBe(
			"Paciente desativado. 2 retornos marcados como “Desistiu”.",
		);
	});
});

describe("patientListDetails", () => {
	const none = { guardianName: null, guardianPhone: null, birthDate: null };

	it("joins guardian, phone and birth date, whichever are known", () => {
		expect(
			patientListDetails({
				guardianName: "Responsável Teste",
				guardianPhone: "11987654321",
				birthDate: "2020-05-17",
			}),
		).toBe("Responsável Teste · (11) 98765-4321 · Nasc. 17/05/2020");
		expect(patientListDetails({ ...none, birthDate: "2020-05-17" })).toBe(
			"Nasc. 17/05/2020",
		);
	});

	it("is null when nothing is known", () => {
		expect(patientListDetails(none)).toBeNull();
	});
});
