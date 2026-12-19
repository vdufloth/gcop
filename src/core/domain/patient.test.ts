import { describe, expect, it } from "vitest";
import { patientHint } from "./patient.ts";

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
