import { describe, expect, it } from "vitest";
import { shortcutsHint, statusIn } from "./follow-up-dialog.tsx";
import { nextVisitOffer } from "./follow-up-dialogs.tsx";
import { followUpLabel } from "./follow-up-list.tsx";

function formWith(status: string): FormData {
	const form = new FormData();
	form.set("status", status);
	return form;
}

describe("statusIn", () => {
	it("reads a known status and refuses anything else", () => {
		expect(statusIn(formWith("dropped"))).toBe("dropped");
		expect(statusIn(formWith("cancelled"))).toBeNull();
		expect(statusIn(new FormData())).toBeNull();
	});
});

describe("shortcutsHint", () => {
	it("contracts the preposition with what the shortcuts count from", () => {
		expect(shortcutsHint("2027-03-10", true)).toBe(
			"Opcional. Os atalhos contam a partir do atendimento (10/03/2027).",
		);
		expect(shortcutsHint("2027-03-15", false)).toBe(
			"Opcional. Os atalhos contam a partir de hoje (15/03/2027).",
		);
	});
});

describe("nextVisitOffer", () => {
	const followUp = {
		status: "scheduled" as const,
		patientId: "p1",
		patientName: "Paciente Teste",
		patientActive: true,
	};

	it("offers the next return when the patient attended just now", () => {
		expect(nextVisitOffer(followUp, "attended")).toEqual({
			kind: "next",
			target: { patientId: "p1", patientName: "Paciente Teste" },
		});
	});

	it("offers nothing for another status or for one already attended", () => {
		expect(nextVisitOffer(followUp, "dropped")).toBeNull();
		expect(nextVisitOffer({ ...followUp, status: "attended" }, "attended")).toBeNull();
	});

	it("offers nothing for an inactive patient, whose new follow-up would be refused", () => {
		expect(
			nextVisitOffer({ ...followUp, patientActive: false }, "attended"),
		).toBeNull();
	});
});

describe("followUpLabel", () => {
	it("names the patient, with the hint that tells homonyms apart", () => {
		expect(followUpLabel({ patientName: "Paciente Teste", patientHint: null })).toBe(
			"retorno de Paciente Teste",
		);
		expect(
			followUpLabel({ patientName: "Paciente Teste", patientHint: "Nasc. 17/05/2020" }),
		).toBe("retorno de Paciente Teste (Nasc. 17/05/2020)");
	});
});
