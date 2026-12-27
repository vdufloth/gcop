import type { BrowserContext, Locator, Page } from "@playwright/test";
import { MAIN_USER, SUITE_PASSWORD } from "../support/accounts.ts";
import { expect, signOut, test } from "../support/fixtures.ts";
import { SIGNED_OUT } from "../support/sessions.ts";
import { suiteBaseUrl } from "../support/suite-env.ts";
import { brandClinic, DEFAULT_THEME } from "../support/theme-clinics.ts";

/*
 * The login before anyone signs in: the clinic's name, logo and theme when
 * the page asked for (`?redirect=`) or the last sign-in on this browser (a
 * cookie) names a clinic, and the app's neutral look otherwise. Read-only on
 * the brand clinics (support/theme-clinics.ts); one test signs in with a
 * session of its own.
 */

const LAST_CLINIC_COOKIE = "gcop-last-clinic";

function loginHeading(page: Page): Locator {
	return page.getByRole("heading", { level: 1 });
}

/** The tooth of the neutral login (and of a clinic without a logo): decoration, in the theme's colour. */
function tooth(page: Page): Locator {
	return page.locator('main [data-app-mark="tooth"]');
}

function clinicLogo(page: Page): Locator {
	return page.locator('main img[src^="/api/logos/"]');
}

async function openLogin(page: Page, path = "/login"): Promise<void> {
	await page.goto(path);
	await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
}

async function rememberClinic(context: BrowserContext, slug: string): Promise<void> {
	await context.addCookies([
		{ name: LAST_CLINIC_COOKIE, value: slug, url: suiteBaseUrl(), httpOnly: true },
	]);
}

async function expectNeutral(page: Page): Promise<void> {
	await expect(loginHeading(page)).toHaveText("GCOP");
	await expect(tooth(page)).toBeVisible();
	await expect(clinicLogo(page)).toHaveCount(0);
	await expect(page.locator("html")).toHaveAttribute("data-theme", DEFAULT_THEME);
	await expect(page).toHaveTitle("Entrar · GCOP");
}

test.describe("login branding", () => {
	test.use({ storageState: SIGNED_OUT });

	test("without a clinic, the login is neutral @phone", async ({ page }) => {
		await openLogin(page);
		await expectNeutral(page);
	});

	test("the page asked for names the clinic: its name, logo and theme, from the server @phone", async ({
		page,
	}) => {
		const clinic = brandClinic("menta");
		const path = `/login?redirect=${encodeURIComponent(`/${clinic.slug}/atendimentos`)}`;
		await openLogin(page, path);
		await expect(loginHeading(page)).toHaveText(clinic.name);
		await expect(page).toHaveTitle(`Entrar · ${clinic.name} · GCOP`);
		await expect(clinicLogo(page)).toBeVisible();
		expect(
			await clinicLogo(page).evaluate((image: HTMLImageElement) => image.naturalWidth),
		).toBe(240);
		await expect(page.locator("html")).toHaveAttribute("data-theme", "menta");

		// Already in the HTML the server sends: no flash of the neutral look.
		const html = await (await page.request.get(path)).text();
		expect(html).toMatch(/<html[^>]*\sdata-theme="menta"/);
		expect(html).toContain(clinic.name);
	});

	test("the last clinic signed in to names it when the address does not @phone", async ({
		page,
		context,
	}) => {
		const clinic = brandClinic("ceu");
		await rememberClinic(context, clinic.slug);
		await openLogin(page);
		await expect(loginHeading(page)).toHaveText(clinic.name);
		await expect(page.locator("html")).toHaveAttribute("data-theme", "ceu");
		// No logo: the tooth stands in.
		await expect(clinicLogo(page)).toHaveCount(0);
		await expect(tooth(page)).toBeVisible();

		// The address wins over the cookie.
		const other = brandClinic("rosa-algodao");
		await openLogin(page, `/login?redirect=/${other.slug}`);
		await expect(loginHeading(page)).toHaveText(other.name);
		await expect(page.locator("html")).toHaveAttribute("data-theme", "rosa-algodao");
	});

	test("an unknown or malformed clinic is the neutral login", async ({
		page,
		context,
	}) => {
		for (const redirect of ["/nao-existe/atendimentos", "//evil.com/x", "/api/logos"]) {
			await openLogin(page, `/login?redirect=${encodeURIComponent(redirect)}`);
			await expectNeutral(page);
		}
		for (const slug of ["nao-existe", "../exemplo", "api"]) {
			await rememberClinic(context, slug);
			await openLogin(page);
			await expectNeutral(page);
		}
	});

	test("signing in remembers the clinic; signing out keeps it for the next login", async ({
		page,
		context,
	}) => {
		const clinic = brandClinic("menta");
		await openLogin(page, `/login?redirect=/${clinic.slug}/retornos`);
		await page.getByLabel("E-mail").fill(MAIN_USER.email);
		await page.getByLabel("Senha").fill(SUITE_PASSWORD);
		await page.getByRole("button", { name: "Entrar" }).click();
		await expect(
			page.getByRole("heading", { name: "Retornos", level: 1 }),
		).toBeVisible();
		await expect(page.locator("html")).toHaveAttribute("data-theme", "menta");

		const remembered = (await context.cookies()).find(
			(cookie) => cookie.name === LAST_CLINIC_COOKIE,
		);
		expect(remembered).toMatchObject({
			value: clinic.slug,
			httpOnly: true,
			sameSite: "Lax",
			path: "/",
		});
		// Long-lived: about 400 days.
		expect((remembered?.expires ?? 0) * 1000 - Date.now()).toBeGreaterThan(
			300 * 24 * 60 * 60 * 1000,
		);

		await signOut(page);
		await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
		await expect(loginHeading(page)).toHaveText(clinic.name);
		await expect(page.locator("html")).toHaveAttribute("data-theme", "menta");
	});
});
