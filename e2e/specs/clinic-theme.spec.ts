import type { Page } from "@playwright/test";
import { CLINIC } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import { openSettings } from "../support/settings-screen.ts";
import { DEFAULT_THEME, THEMES, themeClinicOf } from "../support/theme-clinics.ts";

/*
 * The clinic's theme, chosen in Configurações → Clínica: it is saved, it is
 * in the HTML the server sends (so the page never shows another theme
 * first), and it reaches every screen of the clinic. Writes only to its own
 * clinic of the theme pool.
 */

/** The page as the server sends it, before any script runs. */
async function serverHtml(page: Page, path: string): Promise<string> {
	const answer = await page.request.get(path);
	expect(answer.status()).toBe(200);
	return answer.text();
}

function htmlTheme(html: string): string | null {
	return /<html[^>]*\sdata-theme="([^"]+)"/.exec(html)?.[1] ?? null;
}

function themeColor(html: string): string | null {
	return /<meta name="theme-color" content="([^"]+)"/.exec(html)?.[1] ?? null;
}

test.describe("clinic theme", () => {
	test("each theme chosen is saved and comes in the server's first HTML", async ({
		page,
	}, testInfo) => {
		const clinic = themeClinicOf(testInfo);
		const home = `/${clinic.slug}`;
		await openSettings(page, clinic.slug);
		const colors = new Set<string>();

		// The last one is the default, so the clinic ends as it started.
		for (const theme of [...THEMES.slice(1), THEMES[0]]) {
			const option = page.getByRole("radio", { name: theme.label, exact: true });
			await option.check();
			await page.getByRole("button", { name: "Salvar", exact: true }).click();
			await expect(page.getByText("Configurações salvas.").first()).toBeVisible();
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme.id);

			const html = await serverHtml(page, home);
			expect(htmlTheme(html), theme.id).toBe(theme.id);
			colors.add(themeColor(html) ?? "");
			// Another screen of the clinic, from the server too.
			expect(htmlTheme(await serverHtml(page, `${home}/atendimentos`))).toBe(theme.id);

			await page.reload();
			await expect(
				page.getByRole("radio", { name: theme.label, exact: true }),
			).toBeChecked();
		}
		// The browser bar follows the theme: one colour per theme.
		expect(colors.size).toBe(THEMES.length);
		expect([...colors].every((color) => /^#[0-9a-f]{6}$/.test(color))).toBe(true);
	});

	test("a clinic that never chose has the default theme; the manifest stays neutral", async ({
		page,
	}) => {
		expect(htmlTheme(await serverHtml(page, `/${CLINIC.slug}`))).toBe(DEFAULT_THEME);

		const manifest = await (await page.request.get("/manifest.webmanifest")).json();
		expect(manifest).toMatchObject({ name: "GCOP", short_name: "GCOP" });
	});
});
