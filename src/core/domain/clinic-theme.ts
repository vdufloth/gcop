/**
 * The clinic's visual theme: one of a few ready-made looks (colours, fonts,
 * the flower wallpaper), never free colours. Each id has a block of CSS
 * variables in `src/styles.css` (`[data-theme="<id>"]`), checked for contrast
 * by `src/lib/theme-contrast.test.ts`. Adding a theme means: the id here, its
 * block there, its fonts, and its line in `docs/ai/temas-propostos.md`.
 */

export const CLINIC_THEMES = [
	{ id: "lavanda", label: "Lavanda" },
	{ id: "rosa-algodao", label: "Rosa Algodão" },
	{ id: "menta", label: "Menta" },
	{ id: "ceu", label: "Céu" },
] as const;

export type ClinicTheme = (typeof CLINIC_THEMES)[number]["id"];

/** What a new clinic gets, and what the login shows before a clinic is known. */
export const DEFAULT_CLINIC_THEME: ClinicTheme = "lavanda";

export const CLINIC_THEME_IDS: readonly ClinicTheme[] = CLINIC_THEMES.map(
	(theme) => theme.id,
);

/**
 * Whether a value is one of the themes the app offers.
 *
 * Example: `isClinicTheme("menta")` → `true`; `isClinicTheme("roxo")` → `false`.
 */
export function isClinicTheme(value: unknown): value is ClinicTheme {
	return typeof value === "string" && (CLINIC_THEME_IDS as string[]).includes(value);
}

/**
 * The theme to draw with: the stored value when the app still offers it, the
 * default otherwise (a theme removed from the list after a clinic chose it).
 *
 * Example: `clinicThemeOrDefault("ceu")` → `"ceu"`; `clinicThemeOrDefault("x")` → `"lavanda"`.
 */
export function clinicThemeOrDefault(value: unknown): ClinicTheme {
	return isClinicTheme(value) ? value : DEFAULT_CLINIC_THEME;
}

/** The theme's name as the screens show it. */
export function clinicThemeLabel(theme: ClinicTheme): string {
	return CLINIC_THEMES.find((entry) => entry.id === theme)?.label ?? theme;
}
