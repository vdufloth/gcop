import { describe, expect, it } from "vitest";
import { type CheckedControl, placeProblems, problemOf } from "./field-problems.ts";

const control = (
	type: string,
	validity: Partial<ValidityState>,
	more: Partial<CheckedControl> = {},
): CheckedControl => ({
	type,
	validity,
	validationMessage: "Please fill out this field.",
	...more,
});

describe("problemOf", () => {
	it("has nothing to say about a valid control", () => {
		expect(problemOf(control("text", { valid: true }))).toBeNull();
	});

	it("never shows the browser's own sentence", () => {
		const blank = { valueMissing: true };
		expect(problemOf(control("text", blank))).toBe("Preencha este campo.");
		expect(problemOf(control("date", blank))).toBe("Informe a data.");
		expect(problemOf(control("text", blank, { missing: "Informe o nome." }))).toBe(
			"Informe o nome.",
		);
		expect(problemOf(control("text", { patternMismatch: true }))).toBe(
			"Valor inválido.",
		);
	});

	it("shows what a control says of itself", () => {
		const own = { validationMessage: "Escolha o paciente." };
		expect(problemOf(control("search", { customError: true }, own))).toBe(
			"Escolha o paciente.",
		);
	});

	it("tells a half-typed date from a blank one, required or not", () => {
		const message = "Data incompleta ou inexistente. Confira o dia e o mês.";
		expect(problemOf(control("date", { badInput: true }))).toBe(message);
		expect(problemOf(control("date", { badInput: true, valueMissing: true }))).toBe(
			message,
		);
	});

	it("says the limit that was passed", () => {
		expect(
			problemOf(control("date", { rangeOverflow: true }, { max: "2027-03-15" })),
		).toBe("Use uma data até 15/03/2027.");
		expect(
			problemOf(control("date", { rangeUnderflow: true }, { min: "2027-03-15" })),
		).toBe("Use uma data a partir de 15/03/2027.");
		const range = { min: "0", max: "365" };
		for (const validity of [
			{ rangeOverflow: true },
			{ stepMismatch: true },
			{ badInput: true },
		]) {
			expect(problemOf(control("number", validity, range))).toBe(
				"Use um número inteiro de 0 a 365.",
			);
		}
	});
});

describe("placeProblems", () => {
	it("puts each problem at its field, the first of each, and the rest apart", () => {
		const problems = [
			{ path: "name", message: "Informe o nome." },
			{ path: "name", message: "O nome é longo." },
			{ path: "guardians", message: "São no máximo 6." },
			{ path: "", message: "Dados inválidos." },
			{ path: "id", message: "Dados inválidos." },
		];
		expect(placeProblems(problems, { name: "payer-name" })).toEqual({
			fields: { "payer-name": "Informe o nome." },
			others: ["São no máximo 6.", "Dados inválidos."],
		});
	});
});
