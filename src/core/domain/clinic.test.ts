import { describe, expect, it } from "vitest";
import { isClinicSlug, RESERVED_CLINIC_SLUGS } from "./clinic.ts";

describe("isClinicSlug", () => {
	it("accepts lowercase letters, digits and single hyphens", () => {
		expect(isClinicSlug("exemplo")).toBe(true);
		expect(isClinicSlug("clinica-exemplo-2")).toBe(true);
	});

	it("rejects anything else", () => {
		for (const value of [
			"",
			"Exemplo",
			"a b",
			"a--b",
			"-a",
			"a-",
			"a/b",
			"é",
			7,
			null,
		]) {
			expect(isClinicSlug(value)).toBe(false);
		}
		expect(isClinicSlug("a".repeat(81))).toBe(false);
	});

	it("reserves the names of the app's own routes", () => {
		for (const value of ["api", "login", ...RESERVED_CLINIC_SLUGS]) {
			expect(isClinicSlug(value)).toBe(false);
		}
		expect(isClinicSlug("api-clinica")).toBe(true);
		expect(isClinicSlug("login2")).toBe(true);
	});
});
