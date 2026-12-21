import { describe, expect, it } from "vitest";
import { appendPage, type Listed } from "./-patient-search.ts";

function patient(name: string): Listed["patients"][number] {
	return {
		id: name,
		name,
		birthDate: null,
		guardianName: null,
		guardianPhone: null,
		notes: null,
		active: true,
		version: 1,
		lastAppointment: null,
		nextFollowUp: null,
	};
}

const everyone = { query: "", includeInactive: false };
const first: Listed = {
	criteria: everyone,
	patients: [patient("Paciente A")],
	hasMore: true,
	nextCursor: "Paciente A",
};
const nextPage = {
	patients: [patient("Paciente B")],
	hasMore: false,
	nextCursor: null,
};

describe("appendPage", () => {
	it("appends the page to the list it was asked for", () => {
		expect(appendPage(first, first, nextPage)).toEqual({
			criteria: everyone,
			patients: [patient("Paciente A"), patient("Paciente B")],
			hasMore: false,
			nextCursor: null,
		});
	});

	it("drops a page that arrives after a newer search answered", () => {
		const newer: Listed = {
			criteria: { query: "gabi", includeInactive: false },
			patients: [patient("Gabi Teste")],
			hasMore: false,
			nextCursor: null,
		};
		expect(appendPage(newer, first, nextPage)).toBe(newer);
	});

	it("drops a page already appended", () => {
		const appended = appendPage(first, first, nextPage);
		expect(appendPage(appended, first, nextPage)).toBe(appended);
	});
});
