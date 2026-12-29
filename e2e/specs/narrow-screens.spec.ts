import type { Locator, Page } from "@playwright/test";
import { CLINIC, CURRENT_MONTH, PARTNERS } from "../model/dataset.ts";
import {
	CASH_MONTH,
	FILTER_MONTH,
	WIDE_MONTH,
} from "../support/appointment-workshop-data.ts";
import { expect, test } from "../support/fixtures.ts";
import { recordRows } from "../support/screen.ts";
import { areaList, optionTexts, pickArea } from "../support/settings-screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Small phones: no screen scrolls sideways, the month and the year are whole,
 * the filters fold and the "Mais" sheet tells there is more. Read-only.
 */

const HOME = `/${CLINIC.slug}`;

async function hrefOf(link: Locator): Promise<string> {
	const href = await link.first().getAttribute("href");
	if (!href) throw new Error("Expected a link with an address.");
	return href;
}

/** Every screen of the clinic, with the ones reached through a record. */
async function everyScreen(page: Page): Promise<string[]> {
	const main = page.getByRole("main");
	await page.goto(`${HOME}/atendimentos?month=${CURRENT_MONTH}`);
	const appointment = await hrefOf(recordRows(page).getByRole("link"));
	await page.goto(`${HOME}/pacientes`);
	const patient = await hrefOf(main.getByRole("link", { name: "Ágata Exemplo" }));
	await page.goto(`${HOME}/relatorios/parceiro?month=${CURRENT_MONTH}`);
	const report = await hrefOf(
		main.getByRole("link", {
			name: new RegExp(`^Ver relatório de ${PARTNERS[0].name}`),
		}),
	);
	await page.goto(`${HOME}/configuracoes`);
	const tabs = [`${HOME}/configuracoes`];
	for (const area of (await optionTexts(areaList(page))).slice(1)) {
		const before = page.url();
		await pickArea(page, area);
		await expect(page).not.toHaveURL(before);
		const { pathname, search } = new URL(page.url());
		tabs.push(pathname + search);
	}
	expect(new Set(tabs).size).toBe(tabs.length);
	expect(tabs).toContain(`${HOME}/configuracoes?tab=chart`);
	const wide = `/${WORKSHOPS.appointments.slug}/atendimentos?month=${WIDE_MONTH}`;
	const wideReceipts = `/${WORKSHOPS.receipts.slug}/recebimentos?month=`;
	return [
		HOME,
		...["", "/novo", "/em-aberto", "/proximos"].map((p) => `${HOME}/atendimentos${p}`),
		appointment,
		`${appointment}/editar`,
		`${HOME}/pacientes`,
		...["", "?tab=ficha", "?tab=odontograma", "?tab=historico", "?tab=financeiro"].map(
			(tab) => `${patient}${tab}`,
		),
		`${patient}/editar`,
		`${HOME}/retornos`,
		`${HOME}/recebimentos`,
		`${HOME}/despesas`,
		`${HOME}/notas-fiscais`,
		`${HOME}/fluxo-de-caixa`,
		`${HOME}/fluxo-de-caixa?view=all`,
		`${HOME}/fluxo-de-caixa?month=2032-06`,
		`${HOME}/resumo`,
		`${HOME}/resumo?year=2032`,
		`${HOME}/resumo/${CURRENT_MONTH}`,
		`${HOME}/relatorios/parceiro?month=${CURRENT_MONTH}`,
		report,
		`${HOME}/conta`,
		...tabs,
		wide,
		`${wideReceipts}${WIDE_MONTH}`,
		`${wideReceipts}${CASH_MONTH}`,
	];
}

test("no screen scrolls sideways at 360 nor at 320 px @phone-only", async ({
	page,
}) => {
	test.setTimeout(150_000);
	const paths = await everyScreen(page);
	const tooWide: string[] = [];
	for (const width of [360, 320]) {
		await page.setViewportSize({ width, height: 640 });
		for (const path of paths) {
			await page.goto(path);
			await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
			const content = await page.evaluate(() => document.documentElement.scrollWidth);
			if (content > width) tooWide.push(`${path} at ${width}: ${content}`);
		}
	}
	expect(tooWide).toEqual([]);
});

test("the month and the year are whole at 320 px @phone-only", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto(`${HOME}/atendimentos?month=2026-09`);
	const field = page.getByRole("group", { name: "Ir para o mês" });
	for (const name of ["Mês", "Ano"]) {
		const [text, room] = await field
			.getByRole("combobox", { name })
			.evaluate((node: HTMLSelectElement) => {
				const style = getComputedStyle(node);
				const pen = document.createElement("canvas").getContext("2d");
				if (!pen) throw new Error("No canvas to measure the text.");
				pen.font = style.font;
				const sides =
					Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
				const width = pen.measureText(node.selectedOptions[0]?.text ?? "").width;
				return [width, node.clientWidth - sides];
			});
		expect(text, name).toBeLessThanOrEqual(room);
	}
});

test("'Mês atual' stays in the row of the arrows and keeps the focus there @phone-only", async ({
	page,
}) => {
	const next = page.getByRole("button", { name: "Próximo mês" });
	const current = page.getByRole("button", { name: "Mês atual" });
	for (const width of [360, 375, 390]) {
		await page.setViewportSize({ width, height: 800 });
		await page.goto(`${HOME}/atendimentos?month=2026-09`);
		await expect(current.getByText("Hoje", { exact: true })).toBeVisible();
		await expect(current).toHaveAccessibleName("Hoje Mês atual");
		const [row, box] = [await next.boundingBox(), await current.boundingBox()];
		expect(box?.y, `at ${width}`).toBe(row?.y);
	}
	await current.click();
	await expect(page).toHaveURL(new RegExp(`month=${CURRENT_MONTH}`));
	await expect(current).toHaveCount(0);
	await expect(next).toBeFocused();
});

test("the filters fold into a button that counts them, each removable below it @phone-only", async ({
	page,
}) => {
	const { slug } = WORKSHOPS.appointments;
	await page.goto(`/${slug}/atendimentos?month=${FILTER_MONTH}`);
	await expect(page.getByLabel("Filtrar por paciente")).toBeVisible();
	const status = page.getByLabel("Situação");
	await expect(status).toBeHidden();
	const filters = page.getByRole("button", { name: /^Filtros/ });
	await expect(filters).toHaveAttribute("aria-expanded", "false");
	await filters.click();
	await status.selectOption({ label: "Parcial" });
	await expect(recordRows(page).filter({ hasText: "Paciente Filtro" })).toHaveCount(1);
	await filters.click();
	await expect(status).toBeHidden();
	await expect(filters).toHaveAccessibleName(/1 ativo$/);

	const active = page.getByRole("list", { name: "Filtros ativos" });
	await active
		.getByRole("button", { name: "Tirar o filtro Situação: Parcial" })
		.click();
	await expect(active).toHaveCount(0);
	await expect(filters).toBeFocused();
	await expect(page).not.toHaveURL(/status=/);

	for (const path of ["/recebimentos", "/despesas"]) {
		await page.goto(`${HOME}${path}`);
		await expect(page.getByRole("button", { name: "Filtros" })).toBeVisible();
	}
});

test("the 'Mais' sheet scrolls under its title at 320 × 568 and has two columns lying down @phone-only", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto(HOME);
	await page.getByRole("button", { name: /^Mais/ }).click();
	const sheet = page.getByRole("dialog", { name: "Mais" });
	const last = sheet.getByRole("link", { name: "Minha conta" });
	await last.scrollIntoViewIfNeeded();
	await expect(last).toBeInViewport({ ratio: 1 });
	await expect(sheet.getByRole("heading", { name: "Mais" })).toBeInViewport({
		ratio: 1,
	});
	await expect(sheet.getByRole("button", { name: "Fechar" })).toBeInViewport();

	await page.setViewportSize({ width: 844, height: 390 });
	const [first, second] = await Promise.all(
		[0, 1].map((at) => sheet.getByRole("link").nth(at).boundingBox()),
	);
	expect(first?.y).toBe(second?.y);
	expect(second?.x ?? 0).toBeGreaterThan((first?.x ?? 0) + 200);
});

/** The visible edges of the row that scrolls, and which tab is chosen in it. */
async function tabsRow(tabs: Locator) {
	const edges = await tabs.evaluate((list) => {
		const row = list.parentElement as HTMLElement;
		const box = row.getBoundingClientRect();
		return {
			left: box.left,
			right: box.right,
			middle: box.top + box.height / 2,
			atStart: row.scrollLeft <= 1,
			atEnd: row.scrollLeft >= row.scrollWidth - row.clientWidth - 1,
		};
	});
	const chosen = await tabs.getByRole("tab", { selected: true }).boundingBox();
	if (!chosen) throw new Error("A tab must be chosen and laid out.");
	return { ...edges, chosen };
}

/** The chosen tab is whole in sight and not under the fade (40 px) of an edge. */
async function expectChosenClear(tabs: Locator, about: string): Promise<void> {
	await expect
		.poll(
			async () => {
				const { left, right, atStart, atEnd, chosen } = await tabsRow(tabs);
				const start = atStart ? left : left + 38;
				const end = atEnd ? right : right - 38;
				return chosen.x >= start && chosen.x + chosen.width <= end;
			},
			{ message: about },
		)
		.toBe(true);
}

/** Clear of the fades and still so half a second later: nothing moved the row after. */
async function expectChosenStays(tabs: Locator, about: string): Promise<void> {
	await expectChosenClear(tabs, about);
	await tabs.page().waitForTimeout(500);
	await expectChosenClear(tabs, `${about}, later`);
}

for (const { name, path, tabs: param } of [
	{ name: "the patient", path: "patient", tabs: "Áreas do paciente" },
	{ name: "the follow-ups", path: "/retornos", tabs: "Retornos por situação" },
]) {
	test(`the chosen tab of ${name} is never under the fade, however it was chosen @phone-only`, async ({
		page,
	}) => {
		let address = `${HOME}${path}`;
		if (path === "patient") {
			await page.goto(`${HOME}/pacientes`);
			const main = page.getByRole("main");
			address = await hrefOf(main.getByRole("link", { name: "Ágata Exemplo" }));
		}
		for (const width of [320, 360, 390]) {
			await page.setViewportSize({ width, height: 700 });
			await page.goto(address);
			const tabs = page.getByRole("tablist", { name: param });
			const all = await tabs.getByRole("tab").all();
			expect((await all[0].boundingBox())?.height).toBeGreaterThanOrEqual(44);
			for (const tab of all) {
				await tab.click();
				await expect(tab).toHaveAttribute("aria-selected", "true");
				await expectChosenClear(tabs, `tapped at ${width}`);
			}
			// By the keyboard, back to the first; then by the address.
			for (const tab of [...all].reverse().slice(1)) {
				await page.keyboard.press("ArrowLeft");
				await expect(tab).toBeFocused();
				await expectChosenClear(tabs, `arrow key at ${width}`);
			}
			// The address follows the last key; only then is `tab=` the click's.
			await expect(page).not.toHaveURL(/tab=/);
			await all[3].click();
			await expect(page).toHaveURL(/tab=/);
			await page.reload();
			await expect(all[3]).toHaveAttribute("aria-selected", "true");
			await expectChosenClear(tabs, `address at ${width}`);
		}
	});
}

// One test for each list and width: together they take longer than a test may.
for (const { of, path, name } of [
	{ of: "the patient", path: "patient", name: "Áreas do paciente" },
	{ of: "the follow-ups", path: "/retornos", name: "Retornos por situação" },
]) {
	for (const width of [360, 390]) {
		test(`the chosen tab of ${of} stays in sight after “back” and after the End key at ${width} px @phone-only`, async ({
			page,
		}) => {
			const isPatient = path === "patient";
			let address = `${HOME}${path}`;
			if (isPatient) {
				await page.goto(`${HOME}/pacientes`);
				const main = page.getByRole("main");
				address = await hrefOf(main.getByRole("link", { name: "Ágata Exemplo" }));
			}
			await page.setViewportSize({ width, height: 700 });
			await page.goto(address);
			const tabs = page.getByRole("tablist", { name });
			const first = tabs.getByRole("tab").first();
			const last = tabs.getByRole("tab").last();
			const choose = async (
				tab: Locator,
				about: string,
				act: () => Promise<unknown>,
			) => {
				await act();
				await expect(tab).toHaveAttribute("aria-selected", "true");
				// The screen has loaded: the router has put its scroll positions back.
				await expect(page.locator("main")).not.toHaveAttribute("aria-busy", "true");
				await expectChosenStays(tabs, about);
			};
			await choose(last, "last", () => last.click());
			await choose(first, "first", () => first.click());
			await choose(last, "last again", () => last.click());
			if (isPatient) {
				// There each tab is a step of "back".
				await choose(first, "back", () => page.goBack());
				await choose(last, "back twice", () => page.goBack());
			} else {
				// Here the tab is part of the screen: leave it and come back.
				await page.getByRole("link", { name: "Início" }).first().click();
				await expect(tabs).toHaveCount(0);
				await choose(last, "back", () => page.goBack());
			}
			await choose(first, "first by hand", () => first.click());
			await choose(last, "End", () => page.keyboard.press("End"));
			await choose(first, "Home", () => page.keyboard.press("Home"));
			await choose(last, "End again", () => page.keyboard.press("End"));
		});
	}
}

test("at 360 px the arrow brings the hidden tabs fully in sight; the fade lets taps through @phone-only", async ({
	page,
}) => {
	await page.setViewportSize({ width: 360, height: 640 });
	await page.goto(`${HOME}/retornos`);
	const tabs = page.getByRole("tablist", { name: "Retornos por situação" });
	const last = tabs.getByRole("tab").last();
	await expect(last).not.toBeInViewport({ ratio: 1 });
	const edge = await tabsRow(tabs);

	const fullyShown = async () => {
		const box = await last.boundingBox();
		return box !== null && box.x >= edge.left && box.x + box.width <= edge.right;
	};
	let taps = 0;
	while (!(await fullyShown()) && taps < 6) {
		await page.mouse.click(edge.right - 6, edge.middle);
		taps += 1;
		// The row scrolls smoothly; let it settle before measuring.
		await page.waitForTimeout(500);
	}
	expect(await fullyShown()).toBe(true);
	// The arrows only scroll: the first tab is still the chosen one.
	const first = tabs.getByRole("tab").first();
	await expect(first).toHaveAttribute("aria-selected", "true");
	// Under the fade of the other side, away from its arrow: the tap reaches the tab.
	await page.mouse.click(edge.left + 32, edge.middle);
	await expect(first).toHaveAttribute("aria-selected", "false");
});

/** Expects a control whole inside the screen's margins (16 px). */
async function expectInMargins(page: Page, control: Locator): Promise<void> {
	const box = await control.boundingBox();
	const width = page.viewportSize()?.width ?? 0;
	expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width - 16);
}

test("at 320 px a big invoice and a long button stay inside the margins @phone-only", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto(`/${WORKSHOPS.appointments.slug}/notas-fiscais`);
	const big = page.getByRole("button", { name: /nota de R\$\s123\.456,78/ });
	await expect(big).toHaveCount(2);
	for (const button of await big.all()) await expectInMargins(page, button);

	await page.goto(`${HOME}/configuracoes?tab=payment-methods`);
	const add = page.getByRole("button", { name: "Nova forma de pagamento" });
	await expectInMargins(page, add);
});

test("the 'Mais' sheet does not fade what is whole in sight, lying down @phone-only", async ({
	page,
}) => {
	await page.setViewportSize({ width: 844, height: 390 });
	await page.goto(HOME);
	await page.getByRole("button", { name: /^Mais/ }).click();
	const sheet = page.getByRole("dialog", { name: "Mais" });
	const last = sheet.getByRole("link", { name: "Minha conta" });
	await expect(last).toBeInViewport({ ratio: 1 });
	// The fade is the last thing drawn at the foot of the sheet.
	const fade = sheet.locator("[aria-hidden=true].pointer-events-none");
	await expect
		.poll(() => fade.evaluate((node) => getComputedStyle(node).opacity))
		.toBe("0");
});
