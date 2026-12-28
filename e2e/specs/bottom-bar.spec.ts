import type { Locator, Page } from "@playwright/test";
import { CLINIC } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import { brandClinic, MANY_OVERDUE } from "../support/theme-clinics.ts";

/*
 * How the bottom bar (below 1280 px) lives with the rest of the page: the
 * keyboard's focus, the browser's "back" with a sheet open, the three-digit
 * badge and where "Mais" says the user is. What the bar leads to is in
 * navigation.spec.ts. Read-only: forms are filled in and never saved.
 */

const HOME = `/${CLINIC.slug}`;
const NEW_APPOINTMENT = `${HOME}/atendimentos/novo`;
const SHEETS = ["Mais", "Registrar"];
const TABLET = { width: 1024, height: 768 };

function bar(page: Page): Locator {
	return page.getByRole("navigation", { name: "Navegação principal" });
}

function heading(page: Page, name: string): Locator {
	return page.getByRole("heading", { name, level: 1 });
}

async function openSheet(page: Page, name: string): Promise<Locator> {
	await bar(page)
		.getByRole("button", { name: new RegExp(`^${name}`) })
		.click();
	const sheet = page.getByRole("dialog", { name, exact: true });
	await expect(sheet).toBeVisible();
	return sheet;
}

/** The browser's own button: `page.goBack()` waits for a page load that may not come. */
async function pressBack(page: Page): Promise<void> {
	await page.evaluate(() => window.history.back());
}

/** Home, then "Atendimentos" by the bar: a page with another one behind it. */
async function openWithHistory(page: Page): Promise<void> {
	await page.goto(HOME);
	await bar(page).getByRole("link", { name: "Atendimentos" }).click();
	await expect(heading(page, "Atendimentos")).toBeVisible();
}

/** What Tab reaches inside the screen that ends up, even in part, under the bar. */
async function focusedUnderTheBar(page: Page): Promise<string[]> {
	await page.getByRole("main").focus();
	const hidden: string[] = [];
	let reached = 0;
	for (;;) {
		await page.keyboard.press("Tab");
		const focused = await page.evaluate(() => {
			const active = document.activeElement;
			const nav = document.querySelector("nav:not(.hidden)");
			if (!active || !nav || !document.querySelector("main")?.contains(active)) {
				return null;
			}
			const { top, bottom } = active.getBoundingClientRect();
			// Of a text area, browsers bring the line being written into view.
			const end = active instanceof HTMLTextAreaElement ? top + 32 : bottom;
			const under = end - nav.getBoundingClientRect().top;
			return { under, what: active.id || active.textContent || active.tagName };
		});
		if (focused === null) break;
		reached += 1;
		if (focused.under > 0) hidden.push(`${focused.what}: ${Math.round(focused.under)}`);
	}
	expect(reached).toBeGreaterThan(8);
	return hidden;
}

test.describe("keyboard focus", () => {
	test("no field or button of a form stops behind the bar @phone-only", async ({
		page,
	}) => {
		await page.goto(NEW_APPOINTMENT);
		await expect(heading(page, "Novo atendimento")).toBeVisible();
		expect(await focusedUnderTheBar(page)).toEqual([]);
	});

	test("nor at 1024 px; without a bar nothing is kept free", async ({ page }) => {
		await page.setViewportSize(TABLET);
		await page.goto(NEW_APPOINTMENT);
		await expect(heading(page, "Novo atendimento")).toBeVisible();
		expect(await focusedUnderTheBar(page)).toEqual([]);

		await page.setViewportSize({ width: 1280, height: 900 });
		await expect(page.locator("html")).toHaveCSS("scroll-padding-bottom", "auto");
	});
});

test.describe("'back' with a sheet open", () => {
	for (const name of SHEETS) {
		test(`closes '${name}' and stays on the page @phone-only`, async ({ page }) => {
			await openWithHistory(page);
			const sheet = await openSheet(page, name);
			await pressBack(page);
			await expect(sheet).toBeHidden();
			await expect(heading(page, "Atendimentos")).toBeVisible();
			await expect(page).toHaveURL(/\/atendimentos$/);
			await expect(
				bar(page).getByRole("button", { name: new RegExp(`^${name}`) }),
			).toBeFocused();

			// The next one is an ordinary "back".
			await pressBack(page);
			await expect(page).toHaveURL(new RegExp(`${HOME}$`));
		});
	}

	test("two steps back at once close it and show the page before @phone-only", async ({
		page,
	}) => {
		await openWithHistory(page);
		const sheet = await openSheet(page, "Mais");
		await page.evaluate(() => window.history.go(-2));
		await expect(page).toHaveURL(new RegExp(`${HOME}$`));
		await expect(heading(page, "Resumo de março de 2027")).toBeVisible();
		await expect(sheet).toBeHidden();
	});

	test("a sheet closed any other way leaves no step behind @phone-only", async ({
		page,
	}) => {
		await openWithHistory(page);
		const closings: ((sheet: Locator) => Promise<void>)[] = [
			() => page.keyboard.press("Escape"),
			(sheet) => sheet.getByRole("button", { name: "Fechar" }).click(),
			() => page.mouse.click(20, 20),
		];
		for (const close of closings) {
			const sheet = await openSheet(page, "Mais");
			await close(sheet);
			await expect(sheet).toBeHidden();
			await expect(heading(page, "Atendimentos")).toBeVisible();
		}
		await pressBack(page);
		await expect(page).toHaveURL(new RegExp(`${HOME}$`));
	});

	test("a destination chosen in a sheet is one step from the page @phone-only", async ({
		page,
	}) => {
		await openWithHistory(page);
		for (const { name, link, title } of [
			{ name: "Mais", link: "Despesas", title: "Despesas" },
			{ name: "Registrar", link: "Novo atendimento", title: "Novo atendimento" },
		]) {
			const sheet = await openSheet(page, name);
			await sheet.getByRole("link", { name: new RegExp(`^${link}`) }).click();
			await expect(heading(page, title)).toBeFocused();
			await expect(sheet).toBeHidden();
			await pressBack(page);
			await expect(heading(page, "Atendimentos")).toBeVisible();
			await expect(page).toHaveURL(/\/atendimentos$/);
		}
		await pressBack(page);
		await expect(page).toHaveURL(new RegExp(`${HOME}$`));
	});

	test("an unsaved form is kept, and asked about only when leaving it @phone-only", async ({
		page,
	}) => {
		const asked: string[] = [];
		page.on("dialog", async (dialog) => {
			asked.push(dialog.message());
			await dialog.dismiss();
		});
		await openWithHistory(page);
		await page.getByRole("link", { name: "Novo atendimento" }).first().click();
		const amount = page.getByLabel("Valor", { exact: true });
		await amount.fill("123,45");

		const sheet = await openSheet(page, "Mais");
		await pressBack(page);
		await expect(sheet).toBeHidden();
		expect(asked).toEqual([]);

		await openSheet(page, "Mais");
		await sheet.getByRole("link", { name: "Despesas" }).click();
		await expect
			.poll(() => asked)
			.toEqual(["Descartar as alterações deste formulário?"]);
		await expect(sheet).toBeHidden();
		await expect(page).toHaveURL(/\/atendimentos\/novo$/);
		await expect(amount).toHaveValue("123,45");

		// Refusing on "back" too: the form is still the same one.
		await pressBack(page);
		await expect.poll(() => asked.length).toBe(2);
		await expect(page).toHaveURL(/\/atendimentos\/novo$/);
		await expect(amount).toHaveValue("123,45");
	});
});

test("three digits of overdue follow-ups fit on 'Mais' as '99+' @phone-only", async ({
	page,
}) => {
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 700 });
		await page.goto(`/${brandClinic("ceu").slug}`);
		const more = bar(page).getByRole("button", { name: /^Mais/ });
		await expect(more).toHaveAccessibleName(`Mais Retornos atrasados: ${MANY_OVERDUE}`);
		const badge = more.locator("[data-slot=badge]");
		await expect(badge).toContainText("99+");
		const box = await badge.boundingBox();
		expect((box?.x ?? width) + (box?.width ?? 0), `${width} px`).toBeLessThanOrEqual(
			width,
		);
	}
	const sheet = await openSheet(page, "Mais");
	await expect(sheet.getByRole("link", { name: /^Retornos/ })).toContainText(
		String(MANY_OVERDUE),
	);
});

test("'Mais' is marked on the screens reached from it, and only there @phone-only", async ({
	page,
}) => {
	const more = bar(page).getByRole("button", { name: /^Mais/ });
	for (const path of [
		"/despesas",
		"/resumo/2027-03",
		"/relatorios/parceiro",
		"/conta",
	]) {
		await page.goto(`${HOME}${path}`);
		await expect(more, path).toHaveAttribute("aria-current", "true");
		await expect(bar(page).locator("[aria-current=page]"), path).toHaveCount(0);
	}
	for (const path of ["", "/atendimentos/novo", "/pacientes"]) {
		await page.goto(`${HOME}${path}`);
		await expect(bar(page).locator("[aria-current=page]"), path).toHaveCount(1);
		await expect(more, path).not.toHaveAttribute("aria-current");
	}
});
