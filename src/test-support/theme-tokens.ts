import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CLINIC_THEME_IDS, type ClinicTheme } from "../core/domain/clinic-theme.ts";
import { contrast, type LinearRgb, over, parseColor } from "./color.ts";

/*
 * The theme tokens as the browser gets them, read from src/styles.css itself,
 * so the contrast test checks the real values and not a copy of them.
 */

const STYLES = join(import.meta.dirname, "..", "styles.css");

/** The declarations (`--name: value;`) of every rule whose selector list matches `select`. */
function declarationsOf(css: string, select: (selector: string) => boolean) {
	const tokens = new Map<string, string>();
	const rules = /([^{}]+)\{([^{}]*)\}/g;
	for (const [, selector = "", body = ""] of css.matchAll(rules)) {
		const selectors = selector
			.replace(/\/\*[\s\S]*?\*\//g, "")
			.split(",")
			.map((part) => part.trim());
		if (!selectors.some(select)) continue;
		for (const [, name = "", value = ""] of body.matchAll(
			/(--[\w-]+)\s*:\s*([^;]+);/g,
		)) {
			tokens.set(name, value.trim());
		}
	}
	return tokens;
}

/** Every custom property a theme resolves to: the shared `:root` ones, then its own. */
export function themeTokens(theme: ClinicTheme): Map<string, string> {
	const css = readFileSync(STYLES, "utf8");
	return new Map([
		...declarationsOf(css, (selector) => selector === ":root"),
		...declarationsOf(css, (selector) => selector === `[data-theme="${theme}"]`),
	]);
}

/**
 * A colour token of the theme, as linear sRGB; throws when it is missing. A
 * token that repeats another (`--sidebar: var(--card)`) is followed.
 */
export function themeColor(tokens: Map<string, string>, name: string): LinearRgb {
	const value = tokens.get(name);
	if (value === undefined) throw new Error(`token ${name} is missing`);
	const [, repeated] = /^var\((--[\w-]+)\)$/.exec(value) ?? [];
	if (repeated !== undefined) return themeColor(tokens, repeated);
	return parseColor(value);
}

/** The fills of the flower wallpaper (`--wallpaper`, an SVG in a data URI). */
export function wallpaperColors(tokens: Map<string, string>): LinearRgb[] {
	const wallpaper = tokens.get("--wallpaper") ?? "";
	const hexes = [...wallpaper.matchAll(/fill='%23([0-9a-f]{6})'/gi)].map(
		([, hex]) => `#${hex}`,
	);
	if (hexes.length === 0) throw new Error("no wallpaper colours found");
	return [...new Set(hexes)].map(parseColor);
}

/** The wallpaper group's opacity (`<g opacity='.6'>`). */
const FLOWER_OPACITY = 0.6;
/** The header's tint over the flowers (`.app-band`). */
const BAND_TINT = 0.7;

/**
 * What the header (`.app-band`) shows where nothing is drawn, and over each
 * colour of the flowers: the secondary tint at 70% over the muted page, with
 * the flowers at 60% in between.
 */
export function bandSurfaces(tokens: Map<string, string>): {
	plain: LinearRgb;
	overFlowers: LinearRgb[];
} {
	const muted = themeColor(tokens, "--muted");
	const secondary = themeColor(tokens, "--secondary");
	return {
		plain: over(secondary, BAND_TINT, muted),
		overFlowers: wallpaperColors(tokens).map((fill) =>
			over(secondary, BAND_TINT, over(fill, FLOWER_OPACITY, muted)),
		),
	};
}

/** One contrast requirement: a colour, what it sits on, and the minimum ratio. */
export interface ContrastPair {
	label: string;
	ratio: number;
	minimum: number;
}

/** The figures of the home, by the name of their tokens (`--kpi-<name>`). */
export const KPI_ICONS = ["profit", "appointments", "upcoming", "charges"] as const;

/**
 * The pairs every theme must meet (WCAG 2.2 AA): text 4.5:1; the focus ring
 * and a field's outline (non-text) 3:1, on every surface they meet.
 */
export function themeContrastPairs(theme: ClinicTheme): ContrastPair[] {
	const tokens = themeTokens(theme);
	const color = (name: string) => themeColor(tokens, name);
	const band = bandSurfaces(tokens);
	const surfaces: [string, LinearRgb][] = [
		["card", color("--card")],
		["background", color("--background")],
		["muted", color("--muted")],
		["secondary", color("--secondary")],
		["accent", color("--accent")],
	];
	const pairs: ContrastPair[] = [];
	const add = (label: string, a: LinearRgb, b: LinearRgb, minimum: number) =>
		pairs.push({ label, ratio: contrast(a, b), minimum });

	for (const [name, surface] of surfaces) {
		add(`foreground on ${name}`, color("--foreground"), surface, 4.5);
		add(`muted-foreground on ${name}`, color("--muted-foreground"), surface, 4.5);
		add(`ring on ${name}`, color("--ring"), surface, 3);
	}
	add(
		"primary-foreground on primary",
		color("--primary-foreground"),
		color("--primary"),
		4.5,
	);
	add(
		"primary-foreground on hovered primary",
		color("--primary-foreground"),
		color("--primary-hover"),
		4.5,
	);
	add("primary on card", color("--primary"), color("--card"), 4.5);
	// A link or the active menu item over a hovered row or a tinted chip.
	add("primary on accent", color("--primary"), color("--accent"), 4.5);
	add("primary on secondary", color("--primary"), color("--secondary"), 4.5);
	add("primary on background", color("--primary"), color("--background"), 4.5);
	add(
		"secondary-foreground on secondary",
		color("--secondary-foreground"),
		color("--secondary"),
		4.5,
	);
	add(
		"accent-foreground on accent",
		color("--accent-foreground"),
		color("--accent"),
		4.5,
	);
	// "Excluir", and under the pointer (`hover:bg-destructive/90`, on the dialog).
	const white = parseColor("#ffffff");
	const danger = color("--destructive");
	add("white on destructive", white, danger, 4.5);
	add("white on hovered destructive", white, over(danger, 0.9, color("--card")), 4.5);
	add("input outline on card", color("--input"), color("--card"), 3);
	add("input outline on background", color("--input"), color("--background"), 3);
	for (const surface of ["--sidebar", "--sidebar-accent"]) {
		for (const text of [
			"--sidebar-foreground",
			"--sidebar-accent-foreground",
			"--muted-foreground",
		]) {
			add(`${text} on ${surface}`, color(text), color(surface), 4.5);
		}
		add(`--sidebar-ring on ${surface}`, color("--sidebar-ring"), color(surface), 3);
	}
	add(
		"--sidebar-primary-foreground on --sidebar-primary",
		color("--sidebar-primary-foreground"),
		color("--sidebar-primary"),
		4.5,
	);
	// The home's titles and links sit on the muted page, without a panel.
	add("primary on muted", color("--primary"), color("--muted"), 4.5);
	for (const kpi of KPI_ICONS) {
		const icon = color(`--kpi-${kpi}-foreground`);
		add(`${kpi} icon on its flower`, icon, color(`--kpi-${kpi}`), 4.5);
		// The icon's strokes may leave the petals.
		add(`${kpi} icon on card`, icon, color("--card"), 4.5);
	}
	add("foreground on header", color("--foreground"), band.plain, 4.5);
	// The login's subtitle ("Entrar no GCOP") sits on the band.
	add("muted-foreground on header", color("--muted-foreground"), band.plain, 4.5);
	add("ring on header", color("--ring"), band.plain, 3);
	band.overFlowers.forEach((surface, index) => {
		add(
			`foreground on header flower ${index + 1}`,
			color("--foreground"),
			surface,
			4.5,
		);
		add(
			`muted-foreground on header flower ${index + 1}`,
			color("--muted-foreground"),
			surface,
			4.5,
		);
		add(`ring on header flower ${index + 1}`, color("--ring"), surface, 3);
	});
	return pairs;
}

/** The badges of a status (`--status-<name>` and its `-foreground`). */
export const STATUS_BADGES = [
	"open",
	"partial",
	"paid",
	"unscheduled",
	"scheduled",
	"overdue",
	"inactive",
] as const;

/** The pairs of the colours shared by every theme: alerts and statuses. */
export function sharedContrastPairs(): ContrastPair[] {
	const tokens = themeTokens(CLINIC_THEME_IDS[0] as ClinicTheme);
	const color = (name: string) => themeColor(tokens, name);
	const white = parseColor("#ffffff");
	const pairs: ContrastPair[] = [];
	const add = (label: string, a: LinearRgb, b: LinearRgb) =>
		pairs.push({ label, ratio: contrast(a, b), minimum: 4.5 });
	add("destructive on white", color("--destructive"), white);
	for (const status of STATUS_BADGES) {
		const text = color(`--status-${status}-foreground`);
		add(`status ${status} text on its badge`, text, color(`--status-${status}`));
		add(`status ${status} text on white`, text, white);
	}
	for (const urgency of ["overdue", "upcoming", "done"]) {
		add(`urgency ${urgency} on white`, color(`--urgency-${urgency}`), white);
	}
	return pairs;
}
