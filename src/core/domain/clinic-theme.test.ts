import { describe, expect, it } from "vitest";
import {
	CLINIC_THEME_IDS,
	CLINIC_THEMES,
	clinicThemeLabel,
	clinicThemeOrDefault,
	DEFAULT_CLINIC_THEME,
	isClinicTheme,
} from "./clinic-theme.ts";

describe("clinic themes", () => {
	it("offers the four checked themes, Lavanda first and by default", () => {
		expect(CLINIC_THEME_IDS).toEqual(["lavanda", "rosa-algodao", "menta", "ceu"]);
		expect(DEFAULT_CLINIC_THEME).toBe("lavanda");
		expect(CLINIC_THEMES.map((theme) => theme.label)).toEqual([
			"Lavanda",
			"Rosa Algodão",
			"Menta",
			"Céu",
		]);
	});

	it("recognises only the offered ids", () => {
		for (const id of CLINIC_THEME_IDS) expect(isClinicTheme(id)).toBe(true);
		for (const value of ["", "Lavanda", "pessego", "jardim", "atual", null, 3]) {
			expect(isClinicTheme(value)).toBe(false);
		}
	});

	it("falls back to the default for a value no longer offered", () => {
		expect(clinicThemeOrDefault("menta")).toBe("menta");
		expect(clinicThemeOrDefault("pessego")).toBe("lavanda");
		expect(clinicThemeOrDefault(undefined)).toBe("lavanda");
	});

	it("names each theme in Portuguese", () => {
		expect(clinicThemeLabel("rosa-algodao")).toBe("Rosa Algodão");
		expect(clinicThemeLabel("ceu")).toBe("Céu");
	});
});
