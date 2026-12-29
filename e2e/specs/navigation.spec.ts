import type { Locator, Page } from "@playwright/test";
import { followUpGroups, pendingInvoices } from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, PARTNERS } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import { accountMenu, recordRows } from "../support/screen.ts";
import { brandClinic, THEMES } from "../support/theme-clinics.ts";

/*
 * The menu of a clinic (from 1280 px a sidebar; below it, a bottom bar with the
 * "+" and a "Mais" sheet), the overdue badge and the title of every screen.
 * Read-only, on "exemplo".
 */

const HOME = `/${CLINIC.slug}`;
/** The sidebar's groups, in order; the first and the last have no title. */
const DAILY = ["Início", "Atendimentos", "Pacientes", "Retornos"];
const MONEY = ["Recebimentos", "Despesas", "Notas fiscais", "Fluxo de caixa"];
const ANALYSIS = ["Resumo mensal", "Relatórios"];
const SIDEBAR = [...DAILY, ...MONEY, ...ANALYSIS, "Configurações"];
/** The bottom bar's destinations; every other one is under "Mais". */
const BAR = ["Início", "Atendimentos", "Pacientes"];
const UNDER_MORE = [...SIDEBAR.filter((label) => !BAR.includes(label)), "Minha conta"];
const OVERDUE = followUpGroups().overdue.length;
const OVERDUE_TEXT = `Retornos atrasados: ${OVERDUE}`;
/** The grey number of "Notas fiscais", in words; more than one in "exemplo". */
const TO_ISSUE = pendingInvoices().length;
const TO_ISSUE_NAME = `Notas fiscais ${TO_ISSUE} notas a emitir`;
const TABLET = { width: 1024, height: 800 };
const SIDEBAR_WIDTH = 232;
const RAIL_WIDTH = 48;

/** Where a screen's heading differs from its menu entry, the title follows the heading. */
const HEADINGS: Record<string, string> = { Relatórios: "Relatório do parceiro" };

function titleOf(screen: string): string {
	return `${HEADINGS[screen] ?? screen} · ${CLINIC.name} · GCOP`;
}

/** The menu on screen: the other layout's is hidden, so out of the accessibility tree. */
function menu(page: Page): Locator {
	return page.getByRole("navigation", { name: "Navegação principal" });
}

/** A menu entry by the start of its name: "Retornos" also carries the badge's text. */
function entryOf(scope: Locator, label: string): Locator {
	return scope.getByRole("link", { name: new RegExp(`^${label}`) });
}

/** The names of the links in it, without the overdue badge's text. */
async function linksOf(scope: Locator): Promise<string[]> {
	const texts = await scope.getByRole("link").allInnerTexts();
	return texts.map((text) => text.split("\n")[0].trim());
}

async function openHome(page: Page): Promise<void> {
	await page.goto(HOME);
	await expect(page).toHaveTitle(titleOf("Início"));
}

/** Where the content starts: right after the sidebar, open or as icons. */
async function expectSidebarWidth(page: Page, width: number): Promise<void> {
	await expect
		.poll(async () => Math.round((await menu(page).boundingBox())?.width ?? 0))
		.toBe(width);
}

async function toggleSidebar(page: Page, button: string, width: number): Promise<void> {
	await menu(page).getByRole("button", { name: button }).click();
	await expectSidebarWidth(page, width);
}

/** The sidebar of a screen that is no grid, on moving to it and after a reload. */
async function expectRemembered(page: Page, width: number): Promise<void> {
	await entryOf(menu(page), "Atendimentos").click();
	await expect(page).toHaveTitle(titleOf("Atendimentos"));
	await expectSidebarWidth(page, width);
	await page.reload();
	await expectSidebarWidth(page, width);
}

/** The words of a one-text element that are drawn on more than one line. */
function brokenWords(text: Locator): Promise<string[]> {
	return text.evaluate((element) => {
		const node = element.firstChild;
		if (!node) return ["(no text)"];
		return [...(node.textContent ?? "").matchAll(/\S+/g)]
			.filter(({ 0: word, index }) => {
				const range = document.createRange();
				range.setStart(node, index);
				range.setEnd(node, index + word.length);
				return range.getClientRects().length !== 1;
			})
			.map(([word]) => word);
	});
}

test.describe("sidebar (1280 px)", () => {
	test("reaches every screen and marks the one that is open", async ({ page }) => {
		await openHome(page);
		for (const label of SIDEBAR) {
			await entryOf(menu(page), label).click();
			await expect(page).toHaveTitle(titleOf(label));
			await expect(menu(page).locator("[aria-current=page]")).toHaveText(
				new RegExp(`^${label}`),
			);
		}
	});

	test("lists the destinations in groups, without the bottom bar", async ({ page }) => {
		await openHome(page);
		await expect(menu(page)).toHaveCount(1);
		expect(await linksOf(menu(page))).toEqual(SIDEBAR);
		expect(await linksOf(menu(page).getByRole("group", { name: "Dinheiro" }))).toEqual(
			MONEY,
		);
		expect(await linksOf(menu(page).getByRole("group", { name: "Análise" }))).toEqual(
			ANALYSIS,
		);
		await expect(menu(page).getByRole("button", { name: "Registrar" })).toHaveCount(0);
		await expect(page.getByRole("banner")).toHaveCount(0);
	});

	test("'Retornos' carries the count of overdue follow-ups, also as an icon", async ({
		page,
	}) => {
		await openHome(page);
		const entry = entryOf(menu(page), "Retornos");
		await expect(entry).toHaveAccessibleName(`Retornos ${OVERDUE_TEXT}`);
		await menu(page).getByRole("button", { name: "Recolher menu" }).click();
		await expect(entry).toHaveAccessibleName(`Retornos ${OVERDUE_TEXT}`);
	});

	test("'Notas fiscais' carries the count of invoices to issue", async ({ page }) => {
		expect(TO_ISSUE).toBeGreaterThan(1);
		await openHome(page);
		const entry = entryOf(menu(page), "Notas fiscais");
		await expect(entry).toHaveAccessibleName(TO_ISSUE_NAME);
		await expect(entry.getByText(String(TO_ISSUE), { exact: true })).toBeVisible();
	});

	test("the account menu leads to 'Minha conta'", async ({ page }) => {
		await openHome(page);
		await accountMenu(page).click();
		await page.getByRole("menuitem", { name: "Minha conta" }).click();
		await expect(page).toHaveTitle(titleOf("Minha conta"));
	});

	test("folds into icons, says each name, and stays folded after a reload", async ({
		page,
		context,
	}) => {
		await openHome(page);
		await expectSidebarWidth(page, SIDEBAR_WIDTH);
		await menu(page).getByRole("button", { name: "Recolher menu" }).click();
		await expectSidebarWidth(page, RAIL_WIDTH);
		await entryOf(menu(page), "Atendimentos").hover();
		await expect(page.getByRole("tooltip", { name: "Atendimentos" })).toBeVisible();
		// Every icon can be pressed: nothing invisible lies over it.
		for (const label of SIDEBAR) {
			await entryOf(menu(page), label).click({ trial: true });
		}

		// The server already draws it folded: no menu opening and closing on arrival.
		const html = await (await page.request.get(HOME)).text();
		expect(html).toMatch(/data-state="collapsed"[^>]*data-slot="sidebar"/);
		await page.reload();
		await expectSidebarWidth(page, RAIL_WIDTH);
		// What stays on the device is that choice, and nothing else.
		const cookie = (await context.cookies()).find(
			({ name }) => name === "sidebar_state",
		);
		expect(cookie?.value).toBe("false");

		await page.keyboard.press("Control+b");
		await expectSidebarWidth(page, SIDEBAR_WIDTH);
	});

	test("a twelve-month grid gets the icons, from the server on, without changing the choice", async ({
		page,
	}) => {
		for (const path of ["/resumo", "/fluxo-de-caixa"]) {
			const html = await (await page.request.get(`${HOME}${path}`)).text();
			expect(html, path).toMatch(/data-state="collapsed"[^>]*data-slot="sidebar"/);
			await page.goto(`${HOME}${path}`);
			await expectSidebarWidth(page, RAIL_WIDTH);
			// "Detalhes" open is the widest the summary gets.
			if (path === "/resumo") {
				await page.getByRole("button", { name: "Detalhes" }).click();
			}
			// The whole year is on screen, with nothing to scroll sideways.
			const frame = page.getByRole("table").locator("xpath=..");
			const { scroll, client } = await frame.evaluate((node) => ({
				scroll: node.scrollWidth,
				client: node.clientWidth,
			}));
			expect(scroll, path).toBeLessThanOrEqual(client);
		}
		await entryOf(menu(page), "Atendimentos").click();
		await expect(page).toHaveTitle(titleOf("Atendimentos"));
		await expectSidebarWidth(page, SIDEBAR_WIDTH);

		// Opened by hand over a grid, it lasts until the next screen.
		await entryOf(menu(page), "Resumo mensal").click();
		await expectSidebarWidth(page, RAIL_WIDTH);
		await menu(page).getByRole("button", { name: "Expandir menu" }).click();
		await expectSidebarWidth(page, SIDEBAR_WIDTH);
		await entryOf(menu(page), "Fluxo de caixa").click();
		await expect(page).toHaveTitle(titleOf("Fluxo de caixa"));
		await expectSidebarWidth(page, RAIL_WIDTH);
	});

	test("the whole year fits a grid at 1280 px in every theme", async ({ page }) => {
		for (const path of ["/resumo", "/fluxo-de-caixa?view=all"]) {
			await page.goto(`${HOME}${path}`);
			await expect(page.locator("body:not([aria-busy])")).toHaveCount(1);
			if (path === "/resumo") {
				await page.getByRole("button", { name: "Detalhes" }).click();
			}
			for (const { id } of THEMES) {
				// "exemplo" is read-only: the page's theme changes, not the clinic's.
				const cut = await page.getByRole("table").evaluate(async (table, theme) => {
					document.documentElement.dataset.theme = theme;
					// The layout asks for the theme's fonts; only then can they be awaited.
					table.getBoundingClientRect();
					await document.fonts.ready;
					const frame = table.parentElement as HTMLElement;
					return frame.scrollWidth - frame.clientWidth;
				}, id);
				expect(cut, `${path} in ${id}`).toBeLessThanOrEqual(0);
			}
		}
	});

	test("a grid's menu opened and folded again leaves the other screens open", async ({
		page,
	}) => {
		await openHome(page);
		await entryOf(menu(page), "Resumo mensal").click();
		await expectSidebarWidth(page, RAIL_WIDTH);
		await toggleSidebar(page, "Expandir menu", SIDEBAR_WIDTH);
		await toggleSidebar(page, "Recolher menu", RAIL_WIDTH);
		await expectRemembered(page, SIDEBAR_WIDTH);
	});

	test("a grid's menu left open leaves the other screens folded", async ({ page }) => {
		await openHome(page);
		await toggleSidebar(page, "Recolher menu", RAIL_WIDTH);
		await entryOf(menu(page), "Resumo mensal").click();
		await expect(page).toHaveTitle(titleOf("Resumo mensal"));
		await toggleSidebar(page, "Expandir menu", SIDEBAR_WIDTH);
		await expectRemembered(page, RAIL_WIDTH);
	});

	test("Ctrl+B does nothing at 1024 px, where there is no sidebar", async ({
		page,
		context,
	}) => {
		const wide = page.viewportSize() ?? { width: 1280, height: 900 };
		await openHome(page);
		for (const { button, width, cookie } of [
			{ button: "Recolher menu", width: RAIL_WIDTH, cookie: "false" },
			{ button: "Expandir menu", width: SIDEBAR_WIDTH, cookie: "true" },
		]) {
			await toggleSidebar(page, button, width);
			await page.setViewportSize(TABLET);
			await expect(menu(page).getByRole("button", { name: "Registrar" })).toBeVisible();
			await page.keyboard.press("Control+b");
			const kept = (await context.cookies()).find(
				({ name }) => name === "sidebar_state",
			);
			expect(kept?.value, button).toBe(cookie);
			await page.setViewportSize(wide);
			await expectSidebarWidth(page, width);
		}
	});

	test("a wide logo goes above the clinic's name, whose words stay whole", async ({
		page,
	}) => {
		const clinic = brandClinic("lavanda");
		await page.goto(`/${clinic.slug}`);
		const logo = menu(page).getByRole("img", { name: clinic.name });
		const name = menu(page).getByText(clinic.name, { exact: true });
		await expect(logo).toHaveJSProperty("complete", true);
		const [logoBox, nameBox] = [await logo.boundingBox(), await name.boundingBox()];
		if (!logoBox || !nameBox)
			throw new Error("the logo and the name must be on screen");
		expect(logoBox.height).toBeGreaterThanOrEqual(30);
		expect(logoBox.y + logoBox.height).toBeLessThanOrEqual(nameBox.y);
		expect(await brokenWords(name)).toEqual([]);
	});

	test("stays off the paper", async ({ page }) => {
		await openHome(page);
		await page.emulateMedia({ media: "print" });
		await expect(menu(page)).toHaveCount(0);
	});
});

async function openMore(page: Page): Promise<Locator> {
	await menu(page).getByRole("button", { name: /^Mais/ }).click();
	const sheet = page.getByRole("dialog", { name: "Mais" });
	await expect(sheet).toBeVisible();
	return sheet;
}

async function expectEveryScreenFromTheBar(page: Page): Promise<void> {
	await openHome(page);
	for (const label of BAR) {
		await entryOf(menu(page), label).click();
		await expect(page).toHaveTitle(titleOf(label));
	}
	for (const label of UNDER_MORE) {
		const sheet = await openMore(page);
		await entryOf(sheet, label).click();
		await expect(page).toHaveTitle(titleOf(label));
		await expect(sheet).toBeHidden();
	}
}

async function expectBarContents(page: Page): Promise<void> {
	await openHome(page);
	await expect(menu(page)).toHaveCount(1);
	await expect(menu(page).getByRole("link")).toHaveText(BAR);
	const inOrder = menu(page).getByRole("link").or(menu(page).getByRole("button"));
	await expect(inOrder.nth(2)).toHaveAccessibleName("Registrar");
	await expect(menu(page).getByRole("button", { name: /^Mais/ })).toHaveAccessibleName(
		`Mais ${OVERDUE_TEXT}`,
	);
	const sheet = await openMore(page);
	expect(await linksOf(sheet)).toEqual(UNDER_MORE);
	await expect(entryOf(sheet, "Retornos")).toHaveAccessibleName(
		`Retornos ${OVERDUE_TEXT}`,
	);
	// Its own number, which does not add to the badge of "Mais".
	await expect(entryOf(sheet, "Notas fiscais")).toHaveAccessibleName(TO_ISSUE_NAME);
	// "Sair" is in the account menu only, and the sheet does not start on a link.
	await expect(sheet.getByText("Sair")).toHaveCount(0);
	await expect(sheet.getByRole("button", { name: "Fechar" })).toBeFocused();
	await sheet.getByRole("button", { name: "Fechar" }).click();
	await expect(sheet).toBeHidden();
}

test.describe("bottom bar", () => {
	test("the bar and the 'Mais' sheet reach every screen @phone-only", async ({
		page,
	}) => {
		await expectEveryScreenFromTheBar(page);
	});

	test("the bar has the '+' in the middle; 'Mais' lists the rest, with the overdue count @phone-only", async ({
		page,
	}) => {
		await expectBarContents(page);
	});

	test("at 1024 px it is still the bar, with every screen", async ({ page }) => {
		await page.setViewportSize(TABLET);
		await expectBarContents(page);
		await expectEveryScreenFromTheBar(page);
	});

	test("the account menu in the header leads to 'Minha conta' @phone-only", async ({
		page,
	}) => {
		await openHome(page);
		const header = page.getByRole("banner");
		await expect(header).toContainText(CLINIC.name);
		await header.getByRole("button", { name: /minha conta e sair$/ }).click();
		await page.getByRole("menuitem", { name: "Minha conta" }).click();
		await expect(page).toHaveTitle(titleOf("Minha conta"));
	});
});

/** What "+" offers in a dialog of a list: the entry, the list and the dialog. */
const REGISTER_IN_LISTS = [
	{
		entry: "Recebimento",
		list: "Recebimentos",
		path: "/recebimentos",
		dialog: /recebimento/i,
	},
	{ entry: "Despesa", list: "Despesas", path: "/despesas", dialog: "Nova despesa" },
	{ entry: "Paciente", list: "Pacientes", path: "/pacientes", dialog: "Novo paciente" },
];

async function register(page: Page, entry: string): Promise<void> {
	await menu(page).getByRole("button", { name: "Registrar" }).click();
	const sheet = page.getByRole("dialog", { name: "Registrar", exact: true });
	await entryOf(sheet, entry).click();
	await expect(sheet).toBeHidden();
}

async function expectRegisterEntries(page: Page): Promise<void> {
	await openHome(page);
	await register(page, "Novo atendimento");
	await expect(page).toHaveTitle(titleOf("Novo atendimento"));

	for (const { entry, list, dialog } of REGISTER_IN_LISTS) {
		await openHome(page);
		await register(page, entry);
		const form = page.getByRole("dialog", { name: dialog });
		await expect(form).toBeVisible();
		await expect(page).toHaveTitle(titleOf(list));

		// Closing drops the parameter, so a reload shows the list alone…
		await form.getByRole("button", { name: "Cancelar" }).click();
		await expect(form).toBeHidden();
		await expect(page).not.toHaveURL(/new=/);
		await page.reload();
		await expect(page.getByRole("dialog")).toHaveCount(0);

		// …and "+" opens it again with the list already there, twice in a row.
		for (let time = 1; time <= 2; time += 1) {
			await register(page, entry);
			await expect(form, `${entry}, time ${time}`).toBeVisible();
			// Not Escape: with a mouse the focus starts in a search, which takes the first.
			await form.getByRole("button", { name: "Cancelar" }).click();
			await expect(form).toBeHidden();
			await expect(page).not.toHaveURL(/new=/);
		}
		await expect(menu(page).getByRole("button", { name: "Registrar" })).toBeFocused();
	}
}

test.describe("'+' (Registrar)", () => {
	test("each of the four opens its form, also from its own list @phone-only", async ({
		page,
	}) => {
		await expectRegisterEntries(page);
	});

	test("the same at 1024 px", async ({ page }) => {
		await page.setViewportSize(TABLET);
		await expectRegisterEntries(page);
	});

	test("on its own list it keeps the month and does not add a step to 'back' @phone-only", async ({
		page,
	}) => {
		await openHome(page);
		await page.goto(`${HOME}/despesas?month=2027-02`);
		await register(page, "Despesa");
		const form = page.getByRole("dialog", { name: "Nova despesa" });
		await expect(form).toBeVisible();
		await expect(page).toHaveURL(/month=2027-02&new=true/);
		await page.keyboard.press("Escape");
		await expect(page).toHaveURL(/despesas\?month=2027-02$/);
		await page.goBack();
		await expect(page).toHaveTitle(titleOf("Início"));
	});

	test("on a slow connection the form still opens again right after closing @phone-only", async ({
		page,
	}) => {
		await page.goto(`${HOME}/despesas?new=true`);
		const form = page.getByRole("dialog", { name: "Nova despesa" });
		await expect(form).toBeVisible();
		await page.route("**/_serverFn/**", async (route) => {
			await new Promise((done) => setTimeout(done, 2000));
			await route.continue();
		});
		await page.keyboard.press("Escape");
		await expect(form).toBeHidden();
		// The screen without the parameter is still on its way.
		await register(page, "Despesa");
		await expect(form).toBeVisible();
		await page.unrouteAll({ behavior: "wait" });
	});

	test("`?new=true` in the address opens each form @phone", async ({ page }) => {
		for (const { path, dialog } of REGISTER_IN_LISTS) {
			await page.goto(`${HOME}${path}?new=true`);
			const form = page.getByRole("dialog", { name: dialog });
			await form.getByRole("button", { name: "Cancelar" }).click();
			await expect(form).toBeHidden();
			await expect(page).not.toHaveURL(/new=/);
		}
	});
});

test.describe("document titles", () => {
	test("screens outside the menu name themselves without naming anyone @phone", async ({
		page,
	}) => {
		await page.goto(`${HOME}/atendimentos/novo`);
		await expect(page).toHaveTitle(titleOf("Novo atendimento"));
		await page.goto(`${HOME}/atendimentos/em-aberto`);
		await expect(page).toHaveTitle(titleOf("Em aberto"));
		await page.goto(`${HOME}/atendimentos/proximos`);
		await expect(page).toHaveTitle(titleOf("Próximos atendimentos"));
		await page.goto(`${HOME}/resumo/${CURRENT_MONTH}`);
		await expect(page).toHaveTitle(titleOf("Resumo de março de 2027"));

		await page.goto(`${HOME}/atendimentos`);
		await recordRows(page).getByRole("link").first().click();
		await expect(page).toHaveTitle(titleOf("Atendimento"));
		await page.goto(`${new URL(page.url()).pathname}/editar`);
		await expect(page).toHaveTitle(titleOf("Editar atendimento"));

		// A patient's name never reaches the title: titles end up in the history.
		await page.goto(`${HOME}/pacientes`);
		await page.getByRole("link", { name: "Ágata Exemplo" }).click();
		await expect(page).toHaveTitle(titleOf("Paciente"));
		await page.goto(`${new URL(page.url()).pathname}/editar`);
		await expect(page).toHaveTitle(titleOf("Editar cadastro"));
	});

	test("a partner's report is titled as the PDF will be named", async ({ page }) => {
		const partner = PARTNERS[0].name;
		await page.goto(`${HOME}/relatorios/parceiro?month=${CURRENT_MONTH}`);
		await page
			.getByRole("main")
			.getByRole("link", { name: new RegExp(`^Ver relatório de ${partner}`) })
			.click();
		await expect(page).toHaveTitle(`Repasse – ${partner} – ${CURRENT_MONTH}`);
	});
});

test.describe("addresses", () => {
	test("'/' opens the first clinic by name", async ({ page }) => {
		await page.goto("/");
		await expect(page).toHaveTitle(titleOf("Início"));
		expect(new URL(page.url()).pathname).toBe(HOME);
	});

	test("the old Lançamentos addresses open the same screen, filters kept", async ({
		page,
	}) => {
		const home = `/${CLINIC.slug}`;
		for (const rest of [
			"",
			"?month=2027-02&status=open",
			"/em-aberto?show=100",
			"/novo",
		]) {
			await page.goto(`${home}/lancamentos${rest}`);
			await expect(page).toHaveURL(new RegExp(`${home}/atendimentos`));
			const { pathname, search } = new URL(page.url());
			expect(pathname + search).toBe(`${home}/atendimentos${rest}`);
		}
		await page.goto(`${home}/lancamentos?month=2027-02`);
		await page.getByRole("table").getByRole("link").first().click();
		await expect(page).toHaveURL(/atendimentos\/[\w-]+/);
		const detail = new URL(page.url()).pathname;
		await page.goto(detail.replace("/atendimentos/", "/lancamentos/"));
		await expect(page).toHaveURL(new RegExp(`${detail}`));
	});

	test("an address without a screen keeps the header and the menu @phone", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(/HTTP 404: GET .*\/(nao-existe|9999-99)$/);
		for (const path of ["/nao-existe", "/resumo/9999-99"]) {
			const response = await page.goto(`${HOME}${path}`);
			expect(response?.status()).toBe(404);
			await expect(
				page.getByRole("heading", { name: "Página não encontrada" }),
			).toBeVisible();
			await expect(accountMenu(page)).toBeVisible();
			await expect(entryOf(menu(page), "Início")).toBeVisible();
			// The tab says so too, with the clinic, as every screen of it.
			await expect(page).toHaveTitle(titleOf("Página não encontrada"));
		}
		await page.getByRole("link", { name: "Voltar ao início" }).click();
		await expect(page).toHaveTitle(titleOf("Início"));
	});
});
