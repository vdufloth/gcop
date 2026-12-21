import { describe, expect, it } from "vitest";
import { ageText, patientHint } from "./patient.ts";

describe("patientHint", () => {
	it("prefers the guardian, then the birth date", () => {
		const both = { guardianName: "Responsável Teste", birthDate: "2020-05-17" };
		expect(patientHint(both)).toBe("Resp. Responsável Teste");
		expect(patientHint({ ...both, guardianName: null })).toBe("Nasc. 17/05/2020");
	});

	it("is null when there is nothing to tell homonyms apart", () => {
		expect(patientHint({ guardianName: null, birthDate: null })).toBeNull();
	});
});

describe("ageText", () => {
	it("counts whole years, a year only once its day comes", () => {
		expect(ageText("2020-05-17", "2027-03-15")).toBe("6 anos");
		expect(ageText("2020-03-15", "2027-03-15")).toBe("7 anos");
		expect(ageText("2020-03-16", "2027-03-15")).toBe("6 anos");
		expect(ageText("2026-03-15", "2027-03-15")).toBe("1 ano");
	});

	it("counts months before the first birthday", () => {
		expect(ageText("2026-07-01", "2027-03-15")).toBe("8 meses");
		expect(ageText("2027-02-15", "2027-03-15")).toBe("1 mês");
		expect(ageText("2027-03-01", "2027-03-15")).toBe("0 meses");
		expect(ageText("2026-03-16", "2027-03-15")).toBe("11 meses");
	});

	it("is null without a birth date or with one in the future", () => {
		expect(ageText(null, "2027-03-15")).toBeNull();
		expect(ageText("2027-03-16", "2027-03-15")).toBeNull();
	});
});
