import { createMemoryHistory } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { stepsBackTo, watchTrail } from "./app-trail.ts";

const LIST = "/exemplo/pacientes";
const PATIENT = "/exemplo/pacientes/p1";

function openAt(path: string) {
	const history = createMemoryHistory({ initialEntries: [path] });
	watchTrail(history);
	return history;
}

describe("stepsBackTo", () => {
	it("finds the list a record was opened from, whatever its search", () => {
		const history = openAt(`${LIST}?inactive=true`);
		history.push(PATIENT);
		expect(stepsBackTo(LIST)).toBe(1);
		expect(stepsBackTo(`${LIST}/`)).toBe(1);
		expect(stepsBackTo("/exemplo/retornos")).toBe(0);
	});

	it("steps over the tabs of the record", () => {
		const history = openAt(LIST);
		history.push(PATIENT);
		history.push(`${PATIENT}?tab=ficha`);
		history.push(`${PATIENT}?tab=financeiro`);
		expect(stepsBackTo(LIST)).toBe(3);
	});

	it("is another screen, or an unknown one: not a way back", () => {
		const history = openAt(LIST);
		expect(stepsBackTo(LIST)).toBe(0);
		history.push("/exemplo");
		history.push(PATIENT);
		expect(stepsBackTo(LIST)).toBe(0);
	});

	it("follows back, a replaced entry and a new way ahead", () => {
		const history = openAt(LIST);
		history.push(PATIENT);
		history.push("/exemplo/retornos");
		history.back();
		expect(stepsBackTo(LIST)).toBe(1);
		history.replace("/exemplo/pacientes/p2");
		expect(stepsBackTo(LIST)).toBe(1);
		history.push(`${PATIENT}/editar`);
		expect(stepsBackTo("/exemplo/pacientes/p2")).toBe(1);
	});

	it("asks whether that search is the place the text names", () => {
		const history = openAt(`${PATIENT}?tab=financeiro`);
		history.push(`${PATIENT}/fichas/f1`);
		const isForms = (search: URLSearchParams) => search.get("tab") === "ficha";
		expect(stepsBackTo(PATIENT, isForms)).toBe(0);
		expect(stepsBackTo(PATIENT)).toBe(1);
	});
});
