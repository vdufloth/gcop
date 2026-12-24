import { describe, expect, it } from "vitest";
import { nextOpen, patientSearchFrom, patientTabFromSearch } from "./-tabs.ts";

describe("patientTabFromSearch", () => {
	it("reads the known tabs and leaves the default out of the address", () => {
		expect(patientTabFromSearch({ tab: "ficha" })).toBe("ficha");
		expect(patientTabFromSearch({ tab: "resumo" })).toBeUndefined();
		expect(patientTabFromSearch({ tab: "outra" })).toBeUndefined();
	});
});

describe("patientSearchFrom", () => {
	it("keeps the day of the marks only when it is a date", () => {
		const search = { tab: "odontograma", dia: "2027-03-12" };
		expect(patientSearchFrom(search)).toEqual(search);
		expect(patientSearchFrom({ ...search, dia: "ontem" }).dia).toBeUndefined();
	});
});

describe("nextOpen", () => {
	const later = { urgency: "later", dueDate: "2027-09-01" };
	const overdue = { urgency: "overdue", dueDate: "2027-01-10" };
	const undated = { urgency: "undated", dueDate: null };
	const done = { urgency: "done", dueDate: "2026-01-10" };

	it("is the open one with the earliest date", () => {
		expect(nextOpen([undated, later, done, overdue])).toBe(overdue);
	});

	it("is one without a date only when no other is open", () => {
		expect(nextOpen([done, undated])).toBe(undated);
		expect(nextOpen([done])).toBeUndefined();
	});
});
