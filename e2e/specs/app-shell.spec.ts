import type { Locator, Page } from "@playwright/test";
import { CLINIC } from "../model/dataset.ts";
import { MAIN_USER, SUITE_PASSWORD } from "../support/accounts.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	accountMenu,
	clinicPath,
	expectMonth,
	monthField,
	openScreen,
} from "../support/screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";
import { suiteBaseUrl } from "../support/suite-env.ts";

/*
 * What every screen shares: the moment the app takes over the page, the
 * reload after a deploy, and the sizes a phone needs. Read-only, on "exemplo"
 * (the sign-in of the first test opens a session of its own).
 */

/** The page's body: busy (`aria-busy`) until the app has taken over. */
function body(page: Page): Locator {
	return page.locator("body");
}

/**
 * Holds the app's code: until `release()`, the page has only the server's
 * HTML. Navigates with `location.href`, since `page.goto` waits for the app
 * (fixtures.ts).
 */
async function openHeld(page: Page, path: string): Promise<() => void> {
	let release = () => {};
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route(/\/assets\/.*\.js$/, async (route) => {
		await held;
		await route.continue();
	});
	await page.evaluate((url) => {
		window.location.href = url;
	}, `${suiteBaseUrl()}${path}`);
	return release;
}

test("before the app starts, taps, keys and Enter do nothing and nothing reaches the address @phone", async ({
	openBrowser,
}) => {
	const page = await openBrowser({ storageState: SIGNED_OUT });
	const navigations: string[] = [];
	page.on("framenavigated", (frame) => {
		if (frame === page.mainFrame()) navigations.push(frame.url());
	});
	const release = await openHeld(page, "/login");
	await expect(page.getByLabel("E-mail")).toBeVisible();
	await expect(body(page)).toHaveAttribute("aria-busy", "true");

	// Typing is refused rather than shown and then thrown away.
	await page.getByLabel("E-mail").focus();
	await page.keyboard.type(MAIN_USER.email);
	await expect(page.getByLabel("E-mail")).toHaveValue("");
	await page.keyboard.press("Tab");
	await expect(page.getByLabel("Senha")).toBeFocused();
	await page.keyboard.press("Enter");
	// A tap on "Entrar" does not reach the button yet.
	await expect(
		page.getByRole("button", { name: "Entrar" }).click({ timeout: 1000 }),
	).rejects.toThrow();
	// The browser did not send the form its own way.
	expect(navigations.filter((url) => url.includes("?"))).toEqual([]);
	expect(page.url()).toBe(`${suiteBaseUrl()}/login`);

	release();
	await expect(body(page)).not.toHaveAttribute("aria-busy", "true");
	await page.getByLabel("E-mail").fill(MAIN_USER.email);
	await page.getByLabel("Senha").fill(SUITE_PASSWORD);
	await page.getByRole("button", { name: "Entrar" }).click();
	await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
});

test("before the app starts, the arrow keys do not change the month on screen", async ({
	page,
}) => {
	const release = await openHeld(page, clinicPath(CLINIC.slug, "/atendimentos"));
	const month = monthField(page, "Ir para o mês").getByRole("combobox", {
		name: "Mês",
	});
	await expect(month).toBeVisible();
	await expect(body(page)).toHaveAttribute("aria-busy", "true");
	await month.focus();
	await page.keyboard.press("ArrowUp");
	await expectMonth(page, "Ir para o mês", "2027-03");

	release();
	await expect(body(page)).not.toHaveAttribute("aria-busy", "true");
	// The field and the data agree: still March.
	await expectMonth(page, "Ir para o mês", "2027-03");
	await expect(page.getByRole("heading", { name: "Atendimentos" })).toBeVisible();
	expect(page.url()).not.toContain("2027-02");
});

test("when the app's code never arrives, the page offers a reload", async ({
	page,
}) => {
	test.slow();
	await openHeld(page, clinicPath(CLINIC.slug, "/pacientes"));
	const stalled = page.getByRole("alert").filter({
		hasText: "O app não terminou de carregar.",
	});
	await expect(stalled).toBeVisible({ timeout: 20_000 });

	// The code is there again for new requests; the held ones stay held, unanswered.
	// (A route added later wins over the earlier one. Removing the hold instead
	// could let the held code through and the app start, taking the bar away
	// from under the click.)
	await page.route(/\/assets\/.*\.js$/, (route) => route.continue());
	await stalled.getByRole("link", { name: "Recarregar" }).click();
	await expect(body(page)).not.toHaveAttribute("aria-busy", "true");
	await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
	await expect(stalled).toHaveCount(0);
});

test("a missing piece of code after a deploy reloads the page once, not in a loop", async ({
	page,
}) => {
	await openScreen(page, clinicPath(CLINIC.slug, "/pacientes"), "Pacientes");
	const staleBuild = () =>
		page.evaluate(() =>
			window.dispatchEvent(new Event("vite:preloadError", { cancelable: true })),
		);

	const reloaded = page.waitForEvent("load");
	// `false`: the app took the error over (it reloads instead).
	expect(await staleBuild()).toBe(false);
	await reloaded;
	await expect(body(page)).not.toHaveAttribute("aria-busy", "true");
	await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();

	// Right after that reload the code is still missing: the error is left to the screen.
	expect(await staleBuild()).toBe(true);
});

test("on a phone fields are 16 px (no zoom on iOS) and controls are 44 px tall @phone-only", async ({
	page,
}) => {
	await openScreen(page, clinicPath(CLINIC.slug, "/pacientes"), "Pacientes");
	const search = page.getByLabel("Buscar paciente por nome");
	expect(await search.evaluate((field) => getComputedStyle(field).fontSize)).toBe(
		"16px",
	);
	for (const control of [
		search,
		page.getByRole("button", { name: "Buscar" }),
		page.getByRole("button", { name: "Novo paciente" }),
		accountMenu(page),
		page.getByRole("button", { name: "Registrar", exact: true }),
	]) {
		const box = await control.boundingBox();
		expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
	}

	await openScreen(page, clinicPath(CLINIC.slug, "/atendimentos"), "Atendimentos");
	const filters = page.getByRole("button", { name: "Filtros" });
	expect((await filters.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	await filters.click();
	const partner = page.getByLabel("Parceiro");
	expect(await partner.evaluate((field) => getComputedStyle(field).fontSize)).toBe(
		"16px",
	);
	expect((await partner.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
	const previous = await page
		.getByRole("button", { name: "Mês anterior" })
		.boundingBox();
	expect(previous?.width ?? 0).toBeGreaterThanOrEqual(44);
	expect(previous?.height ?? 0).toBeGreaterThanOrEqual(44);
});

test("the month switcher names the months in Portuguese and moves by month and year", async ({
	page,
}) => {
	await openScreen(page, clinicPath(CLINIC.slug, "/atendimentos"), "Atendimentos");
	const field = page.getByRole("group", { name: "Ir para o mês" });
	const months = field.getByRole("combobox", { name: "Mês" });
	const years = field.getByRole("combobox", { name: "Ano" });
	await expect(months.getByRole("option")).toHaveText([
		"Janeiro",
		"Fevereiro",
		"Março",
		"Abril",
		"Maio",
		"Junho",
		"Julho",
		"Agosto",
		"Setembro",
		"Outubro",
		"Novembro",
		"Dezembro",
	]);
	await expect(years.getByRole("option").first()).toHaveText("2000");
	await expect(years.getByRole("option").last()).toHaveText("2099");

	await years.selectOption("2026");
	await expect(page).toHaveURL(/month=2026-03/);
	await months.selectOption("11");
	await expect(page).toHaveURL(/month=2026-11/);
	await expect(months).toHaveValue("11");
	await expect(years).toHaveValue("2026");
	await page.getByRole("button", { name: "Mês atual" }).click();
	await expect(months).toHaveValue("03");
	await expect(years).toHaveValue("2027");
});

test("the page stops being busy only when every field of the screen works @phone @webkit", async ({
	page,
}) => {
	// Looks at the very moment the mark goes: React keeps `__react…` properties
	// on what it has taken over, and what is typed in the rest is lost.
	await page.addInitScript(() => {
		new MutationObserver((_, observer) => {
			const { body } = document;
			if (body === null || body.getAttribute("aria-busy") === "true") return;
			observer.disconnect();
			const fields = [...document.querySelectorAll("main input, main select")];
			const dead = fields.filter(
				(field) => !Object.keys(field).some((key) => key.startsWith("__reactProps")),
			);
			body.dataset.fields = String(fields.length);
			body.dataset.deadFields = String(dead.length);
		}).observe(document, { subtree: true, attributeFilter: ["aria-busy"] });
	});
	for (const path of ["/atendimentos/novo", "/atendimentos", "/conta"]) {
		await page.goto(clinicPath(CLINIC.slug, path));
		await expect(body(page)).toHaveAttribute("data-fields", /^[1-9]/);
		await expect(body(page), path).toHaveAttribute("data-dead-fields", "0");
	}
});
