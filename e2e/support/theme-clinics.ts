import type { TestInfo } from "@playwright/test";
import { WORKSHOPS, type Workshop } from "./workshops.ts";

/*
 * The clinic themes as the screens name them, and the clinics the theme and
 * login specs use. Written here by hand (specs do not import src/core): a
 * theme added to the app comes here too.
 */

export interface SuiteTheme {
	/** The value of `<html data-theme>`. */
	id: string;
	/** Its name on the settings screen. */
	label: string;
}

export const THEMES: SuiteTheme[] = [
	{ id: "lavanda", label: "Lavanda" },
	{ id: "rosa-algodao", label: "Rosa Algodão" },
	{ id: "menta", label: "Menta" },
	{ id: "ceu", label: "Céu" },
];

/** The look of a login without a clinic and of a clinic that never chose. */
export const DEFAULT_THEME = "lavanda";

/**
 * Where the theme spec changes the theme: one clinic per repetition of the
 * file (`--repeat-each`), so two repetitions never change the same one.
 */
export const THEME_CLINICS: Workshop[] = [
	WORKSHOPS.theme,
	{ slug: "oficina-tema-2", name: "Oficina Tema 2" },
	{ slug: "oficina-tema-3", name: "Oficina Tema 3" },
];

/** The clinic of this repetition of the theme spec. */
export function themeClinicOf(testInfo: TestInfo): Workshop {
	return THEME_CLINICS[testInfo.repeatEachIndex % THEME_CLINICS.length] as Workshop;
}

/** A clinic seeded with a theme, and a logo or not; read-only (the login spec). */
export interface BrandClinic extends Workshop {
	theme: string;
	withLogo: boolean;
}

/** One per theme; read by the login and accessibility specs, never changed. */
export const BRAND_CLINICS: BrandClinic[] = [
	{
		slug: "oficina-marca-lavanda",
		// A long word, for the narrow sidebar.
		name: "Odontopediatria Marca Lavanda",
		theme: "lavanda",
		withLogo: true,
	},
	{
		slug: "oficina-marca-rosa",
		name: "Oficina Marca Rosa",
		theme: "rosa-algodao",
		withLogo: false,
	},
	{
		slug: "oficina-marca-menta",
		name: "Oficina Marca Menta",
		theme: "menta",
		withLogo: true,
	},
	{
		slug: "oficina-marca-ceu",
		name: "Oficina Marca Céu",
		theme: "ceu",
		withLogo: false,
	},
];

/** Overdue follow-ups seeded in the brand clinic "ceu": three digits, for the menus. */
export const MANY_OVERDUE = 120;

/** The brand clinic of a theme. */
export function brandClinic(theme: string): BrandClinic {
	const clinic = BRAND_CLINICS.find((candidate) => candidate.theme === theme);
	if (!clinic) throw new Error(`no brand clinic for theme ${theme}`);
	return clinic;
}
