import { describe, expect, it } from "vitest";
import { toggledMessage } from "./-patient-labels.ts";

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
