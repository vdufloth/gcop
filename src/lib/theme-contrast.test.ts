import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CLINIC_THEME_IDS } from "../core/domain/clinic-theme.ts";
import {
	contrast,
	oklabDistance,
	oklabOf,
	over,
	parseColor,
	toHex,
} from "../test-support/color.ts";
import {
	bandSurfaces,
	STATUS_BADGES,
	sharedContrastPairs,
	themeColor,
	themeContrastPairs,
	themeTokens,
} from "../test-support/theme-tokens.ts";
import { THEME_COLORS } from "./clinic-theme.ts";

/** The pairs below their minimum, one line each; empty when all pass. */
function failing(pairs: { label: string; ratio: number; minimum: number }[]): string[] {
	return pairs
		.filter((pair) => pair.ratio < pair.minimum)
		.map((pair) => `${pair.label}: ${pair.ratio.toFixed(2)} < ${pair.minimum}`);
}

describe("colour arithmetic", () => {
	it("matches the known values", () => {
		const black = parseColor("#000000");
		const white = parseColor("oklch(1 0 0)");
		expect(contrast(black, white)).toBeCloseTo(21, 5);
		expect(contrast(parseColor("#777777"), white)).toBeCloseTo(4.48, 2);
		expect(toHex(parseColor("oklch(0.6279 0.2577 29.23)"))).toBe("#ff0000");
		expect(toHex(over(white, 0.6, black))).toBe("#999999");
	});
});

describe("odontogram", () => {
	it("has every mark at least 3:1 on the enamel, and the words readable", () => {
		const tokens = themeTokens("lavanda");
		const marks = [...tokens.keys()].filter((name) => name.startsWith("--mark-"));
		expect(marks).toHaveLength(8);
		const onEnamel = marks.flatMap((name) =>
			["--tooth-deciduous", "--tooth-permanent"].map((enamel) => ({
				label: `${name} on ${enamel}`,
				ratio: contrast(themeColor(tokens, name), themeColor(tokens, enamel)),
				minimum: 3,
			})),
		);
		const words = ["--mouth-palate", "--mouth-tongue", "--mouth-gum"].map((place) => ({
			label: `--mouth-text on ${place}`,
			ratio: contrast(themeColor(tokens, "--mouth-text"), themeColor(tokens, place)),
			minimum: 4.5,
		}));
		expect(failing([...onEnamel, ...words])).toEqual([]);
	});
});

describe.each(CLINIC_THEME_IDS)("theme %s", (theme) => {
	it("passes WCAG AA for text, the focus ring and field outlines", () => {
		expect(failing(themeContrastPairs(theme))).toEqual([]);
	});

	it("has every colour token defined", () => {
		const tokens = themeTokens(theme);
		for (const name of [
			"--background",
			"--foreground",
			"--card",
			"--primary",
			"--primary-foreground",
			"--secondary",
			"--muted",
			"--muted-foreground",
			"--accent",
			"--border",
			"--input",
			"--ring",
		]) {
			expect(() => themeColor(tokens, name), name).not.toThrow();
		}
		expect(tokens.get("--theme-font-text")).toMatch(/Variable'/);
		expect(tokens.get("--theme-font-heading")).toMatch(/Variable'/);
	});

	it("gives the browser bar the header's tint", () => {
		expect(THEME_COLORS[theme]).toBe(toHex(bandSurfaces(themeTokens(theme)).plain));
	});
});

describe("colours shared by every theme", () => {
	it("keep alerts and statuses legible", () => {
		expect(failing(sharedContrastPairs())).toEqual([]);
	});
});

/**
 * A status badge must not be mistaken for the theme's tint (the `secondary`
 * chips, the header) nor for another status: at least this far apart in
 * OKLab, about twice what people notice side by side.
 */
const DISTINCT = 0.03;

describe("status colours", () => {
	const tokensOf = (theme: (typeof CLINIC_THEME_IDS)[number]) => themeTokens(theme);
	const badgeOf = (tokens: Map<string, string>, status: string) =>
		oklabOf(tokens.get(`--status-${status}`) ?? "");

	it.each(CLINIC_THEME_IDS)("stand apart from the tint of %s", (theme) => {
		const tokens = tokensOf(theme);
		const tint = oklabOf(tokens.get("--secondary") ?? "");
		const close = STATUS_BADGES.filter(
			(status) => oklabDistance(badgeOf(tokens, status), tint) < DISTINCT,
		);
		expect(close).toEqual([]);
	});

	it("stand apart from each other", () => {
		const tokens = tokensOf(CLINIC_THEME_IDS[0]);
		const close: string[] = [];
		STATUS_BADGES.forEach((first, index) => {
			for (const second of STATUS_BADGES.slice(index + 1)) {
				const distance = oklabDistance(badgeOf(tokens, first), badgeOf(tokens, second));
				if (distance < DISTINCT) close.push(`${first}/${second}`);
			}
		});
		expect(close).toEqual([]);
	});

	it("give “Não agendado” more weight than “Agendado”, without the red of late", () => {
		const tokens = tokensOf(CLINIC_THEME_IDS[0]);
		const white = oklabOf("oklch(1 0 0)");
		const weightOf = (status: string) => oklabDistance(badgeOf(tokens, status), white);
		expect(weightOf("unscheduled")).toBeGreaterThan(2 * weightOf("scheduled"));
		for (const red of ["--status-overdue", "--urgency-overdue", "--destructive"]) {
			const distance = oklabDistance(
				badgeOf(tokens, "unscheduled"),
				oklabOf(tokens.get(red) ?? ""),
			);
			expect(distance, red).toBeGreaterThan(0.1);
		}
	});

	it("never borrow the theme's tint in the badge components", () => {
		for (const file of [
			"components/status-badge.tsx",
			"components/follow-up-list.tsx",
		]) {
			const source = readFileSync(join(import.meta.dirname, "..", file), "utf8");
			expect(source, file).not.toMatch(/variant="secondary"|bg-secondary|"secondary"/);
		}
	});
});
