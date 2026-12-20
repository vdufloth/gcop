import { describe, expect, it } from "vitest";
import { DEFAULT_CLINIC_THEME } from "../../core/domain/clinic-theme.ts";
import { clinics } from "./schema.ts";

describe("schema", () => {
	it("gives clinics of before the theme column the default theme", () => {
		expect(clinics.theme.default).toBe(DEFAULT_CLINIC_THEME);
	});
});
