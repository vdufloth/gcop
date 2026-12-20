import figtreeLatin from "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?url";
import nunitoLatin from "@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url";
import nunitoSansLatin from "@fontsource-variable/nunito-sans/files/nunito-sans-latin-wght-normal.woff2?url";
import quicksandLatin from "@fontsource-variable/quicksand/files/quicksand-latin-wght-normal.woff2?url";
import {
	type ClinicTheme,
	clinicThemeOrDefault,
	DEFAULT_CLINIC_THEME,
} from "../core/domain/clinic-theme.ts";

/*
 * The theme of the page being shown, for the root document: `<html
 * data-theme>` (the CSS variables of src/styles.css), the browser bar's
 * colour and the font fetched ahead. All of it is in the server's first HTML,
 * so a clinic's page never flashes in another theme.
 */

/** What the root reads of a match: a route that knows the clinic puts its theme in the context. */
export interface ThemeMatch {
	context?: { clinicTheme?: unknown };
}

/**
 * The theme of the deepest match that names one (a clinic screen, or the
 * login about a clinic); the default theme anywhere else.
 *
 * Example: `themeOfMatches([{}, { context: { clinicTheme: "menta" } }])` → `"menta"`.
 */
export function themeOfMatches(matches: readonly ThemeMatch[]): ClinicTheme {
	for (let index = matches.length - 1; index >= 0; index -= 1) {
		const theme = matches[index]?.context?.clinicTheme;
		if (theme !== undefined) return clinicThemeOrDefault(theme);
	}
	return DEFAULT_CLINIC_THEME;
}

/**
 * `theme-color` of each theme: the header's tint (`--secondary` at 70% over
 * `--muted`), so the browser bar and the installed app's status bar run into
 * the header. Checked against styles.css by theme-contrast.test.ts.
 */
export const THEME_COLORS: Record<ClinicTheme, string> = {
	lavanda: "#f4eeff",
	"rosa-algodao": "#ffebef",
	menta: "#e2f7ed",
	ceu: "#e2f5ff",
};

/** The Latin file of each theme's text face: fetched ahead, it is on every screen. */
export const THEME_TEXT_FONTS: Record<ClinicTheme, string> = {
	lavanda: nunitoSansLatin,
	"rosa-algodao": nunitoLatin,
	menta: quicksandLatin,
	ceu: figtreeLatin,
};
