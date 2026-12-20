/**
 * Renders the PNG icons of the installed app from `public/icons/icon.svg`,
 * the one source, with Playwright's Chromium:
 *
 *   node tools/generate-icons.ts
 *
 * Run it after changing the SVG and commit the PNGs it writes next to it.
 * A development tool: it needs Playwright's Chromium
 * (`pnpm exec playwright install chromium`) and never runs in production.
 *
 * - `icon-192.png`, `icon-512.png`: the icon as drawn, transparent corners;
 * - `icon-maskable-512.png`: full-bleed background, the drawing at 90%
 *   so the tooth stays inside the safe zone (the central circle of 40% radius)
 *   whatever shape the launcher cuts;
 * - `apple-touch-icon.png` (180): full-bleed too, iOS rounds the corners itself
 *   and would show transparent ones as black. Full-bleed icons leave out the
 *   lighter edge of the tile (`#edge`): the launcher draws its own shape;
 * - `favicon-32.png`: the tab icon for browsers that do not take the SVG.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const ICONS_DIR = resolve(import.meta.dirname, "../public/icons");
/** The background of the drawing, repeated where the PNG must have no transparency. */
const BACKGROUND = "#27272a";

interface IconSpec {
	file: string;
	size: number;
	/** Fill the whole square with the background (no transparent corners). */
	fullBleed: boolean;
	/** Share of the side the drawing takes, centred. */
	scale: number;
}

const ICONS: IconSpec[] = [
	{ file: "icon-192.png", size: 192, fullBleed: false, scale: 1 },
	{ file: "icon-512.png", size: 512, fullBleed: false, scale: 1 },
	{ file: "icon-maskable-512.png", size: 512, fullBleed: true, scale: 0.9 },
	{ file: "apple-touch-icon.png", size: 180, fullBleed: true, scale: 1 },
	{ file: "favicon-32.png", size: 32, fullBleed: false, scale: 1 },
];

function pageFor(svg: string, icon: IconSpec): string {
	const drawn = Math.round(icon.size * icon.scale);
	const drawing = icon.fullBleed ? svg.replace(/<rect id="edge"[^>]*\/>/, "") : svg;
	const background = icon.fullBleed ? BACKGROUND : "transparent";
	const source = `data:image/svg+xml;base64,${Buffer.from(drawing).toString("base64")}`;
	return `<!doctype html><html><body style="margin:0;background:${background}">
<div style="width:${icon.size}px;height:${icon.size}px;display:grid;place-items:center">
<img src="${source}" width="${drawn}" height="${drawn}" alt="">
</div></body></html>`;
}

async function main(): Promise<void> {
	const svg = readFileSync(join(ICONS_DIR, "icon.svg"), "utf8");
	const browser = await chromium.launch();
	try {
		for (const icon of ICONS) {
			const page = await browser.newPage({
				viewport: { width: icon.size, height: icon.size },
				deviceScaleFactor: 1,
			});
			await page.setContent(pageFor(svg, icon));
			await page.locator("img").evaluate((image: HTMLImageElement) => image.decode());
			const png = await page.screenshot({ omitBackground: !icon.fullBleed });
			writeFileSync(join(ICONS_DIR, icon.file), png);
			console.log(`public/icons/${icon.file} (${icon.size}×${icon.size})`);
			await page.close();
		}
	} finally {
		await browser.close();
	}
}

await main();
