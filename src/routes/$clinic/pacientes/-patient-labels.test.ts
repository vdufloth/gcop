import { describe, expect, it } from "vitest";
import {
	birthText,
	nextFollowUpParts,
	nextFollowUpText,
	patientListDetails,
	toggledMessage,
} from "./-patient-labels.ts";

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
	const today = "2027-03-15";

	it("joins guardian, phone and birth date with the age, whichever are known", () => {
		expect(
			patientListDetails(
				{
					guardianName: "Responsável Teste",
					guardianPhone: "11987654321",
					birthDate: "2020-05-17",
				},
				today,
			),
		).toBe(
			"Responsável Teste · (11) 98765-4321 · Nasc.\u00a017/05/2020\u00a0(6\u00a0anos)",
		);
		expect(patientListDetails({ ...none, birthDate: "2020-05-17" }, today)).toBe(
			"Nasc.\u00a017/05/2020\u00a0(6\u00a0anos)",
		);
	});

	it("is null when nothing is known", () => {
		expect(patientListDetails(none, today)).toBeNull();
	});
});

describe("birthText", () => {
	it("adds the age to the birth date", () => {
		expect(birthText("2020-05-17", "2027-03-15")).toBe("17/05/2020 (6 anos)");
		expect(birthText("2026-07-01", "2027-03-15")).toBe("01/07/2026 (8 meses)");
	});

	it("keeps only the date when the age makes no sense, and is null when unknown", () => {
		expect(birthText("2027-04-01", "2027-03-15")).toBe("01/04/2027");
		expect(birthText(null, "2027-03-15")).toBeNull();
	});
});

describe("nextFollowUpText", () => {
	it("says how far an overdue or near follow-up is", () => {
		expect(
			nextFollowUpText({
				dueDate: "2027-03-12",
				urgency: "overdue",
				daysRemaining: -3,
			}),
		).toBe("12/03/2027 · atrasado há 3 dias");
		expect(
			nextFollowUpText({
				dueDate: "2027-03-16",
				urgency: "upcoming",
				daysRemaining: 1,
			}),
		).toBe("16/03/2027 · amanhã");
	});

	it("keeps only the date of a later one", () => {
		expect(
			nextFollowUpText({ dueDate: "2027-09-10", urgency: "later", daysRemaining: 179 }),
		).toBe("10/09/2027");
	});

	it("says “Sem data” without a date, and is null without an open follow-up", () => {
		expect(
			nextFollowUpText({ dueDate: null, urgency: "undated", daysRemaining: null }),
		).toBe("Sem data");
		expect(nextFollowUpText(null)).toBeNull();
	});
});

describe("nextFollowUpParts", () => {
	it("splits the date from how far it is", () => {
		expect(
			nextFollowUpParts({
				dueDate: "2027-03-12",
				urgency: "overdue",
				daysRemaining: -3,
			}),
		).toEqual({ date: "12/03/2027", when: "atrasado há 3 dias" });
		expect(
			nextFollowUpParts({
				dueDate: "2027-09-10",
				urgency: "later",
				daysRemaining: 179,
			}),
		).toEqual({ date: "10/09/2027", when: null });
		expect(
			nextFollowUpParts({ dueDate: null, urgency: "undated", daysRemaining: null }),
		).toEqual({ date: "Sem data", when: null });
		expect(nextFollowUpParts(null)).toBeNull();
	});
});
