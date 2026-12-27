import type { Locator, Page } from "@playwright/test";
import { followUpGroups } from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, PARTNERS } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import { recordRows } from "../support/screen.ts";

/*
 * The menu of a clinic (wide: a row and a "Mais" menu; phone: a bottom bar and
 * a "Mais" sheet), the overdue badge and the title of every screen. Read-only,
 * on "exemplo".
 */

const HOME = `/${CLINIC.slug}`;
/**
 * The first seven sit in the wide row at 1280 px (six at 1024 px); the first
 * four on the phone's bar.
 */
const DESTINATIONS = [
	"Início",
	"Atendimentos",
	"Recebimentos",
	"Despesas",
	"Pacientes",
	"Resumo mensal",
	"Fluxo de caixa",
	"Notas fiscais",
	"Retornos",
	"Relatórios",
	"Configurações",
	"Minha conta",
];
const WIDE_ROW = 7;
const NARROW_ROW = 6;
const PHONE_BAR = 4;
const OVERDUE = followUpGroups().overdue.length;

/** Where a screen's heading differs from its menu entry, the title follows the heading. */
const HEADINGS: Record<string, string> = { Relatórios: "Relatório do parceiro" };

function titleOf(screen: string): string {
	return `${HEADINGS[screen] ?? screen} · ${CLINIC.name} · GCOP`;
}

function menu(page: Page): Locator {
	return page.getByRole("navigation", { name: "Navegação principal" });
}

/** A menu entry by the start of its name: "Retornos" also carries the badge's text. */
function entryOf(scope: Locator, role: "link" | "menuitem", label: string): Locator {
	return scope.getByRole(role, { name: new RegExp(`^${label}`) });
}

/** The names of the open "Mais" menu's entries, without the overdue badge's text. */
async function menuEntries(page: Page): Promise<string[]> {
	const entries = page.getByRole("menu").getByRole("menuitem");
	await expect(entries.first()).toBeVisible();
	const texts = await entries.allInnerTexts();
	return texts.map((text) => text.split("\n")[0].trim());
}

async function openHome(page: Page): Promise<void> {
	await page.goto(HOME);
	await expect(page).toHaveTitle(titleOf("Início"));
}

test.describe("wide screen", () => {
	test("the row and the 'Mais' menu reach every screen", async ({ page }) => {
		await openHome(page);
		for (const label of DESTINATIONS.slice(0, WIDE_ROW)) {
			await entryOf(menu(page), "link", label).click();
			await expect(page).toHaveTitle(titleOf(label));
		}
		for (const label of DESTINATIONS.slice(WIDE_ROW)) {
			await menu(page).getByRole("button", { name: /^Mais/ }).click();
			await entryOf(page.getByRole("menu"), "menuitem", label).click();
			await expect(page).toHaveTitle(titleOf(label));
		}
	});

	test("the menu lists the destinations in order, without leftovers", async ({
		page,
	}) => {
		await openHome(page);
		const row = await menu(page).getByRole("link").allInnerTexts();
		expect(row.map((text) => text.split("\n")[0].trim())).toEqual(
			DESTINATIONS.slice(0, WIDE_ROW),
		);
		await menu(page).getByRole("button", { name: /^Mais/ }).click();
		expect(await menuEntries(page)).toEqual(DESTINATIONS.slice(WIDE_ROW));
	});

	test("at 1024 px the row keeps six and 'Mais' starts with the seventh", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1024, height: 800 });
		await openHome(page);
		const row = await menu(page).getByRole("link").allInnerTexts();
		expect(row.map((text) => text.split("\n")[0].trim())).toEqual(
			DESTINATIONS.slice(0, NARROW_ROW),
		);
		await menu(page).getByRole("button", { name: /^Mais/ }).click();
		expect(await menuEntries(page)).toEqual(DESTINATIONS.slice(NARROW_ROW));
	});

	test("money in and money out sit side by side", async ({ page }) => {
		await openHome(page);
		const row = await menu(page).getByRole("link").allInnerTexts();
		const at = row.findIndex((text) => text.trim() === "Recebimentos");
		expect(row[at + 1]?.trim()).toBe("Despesas");
	});

	test("'Mais' and 'Retornos' in it carry the count of overdue follow-ups", async ({
		page,
	}) => {
		await openHome(page);
		const badge = `Retornos atrasados: ${OVERDUE}`;
		const more = menu(page).getByRole("button", { name: /^Mais/ });
		await expect(more).toHaveAccessibleName(`Mais ${badge}`);
		await more.click();
		await expect(
			entryOf(page.getByRole("menu"), "menuitem", "Retornos"),
		).toHaveAccessibleName(`Retornos ${badge}`);
	});
});

test.describe("phone", () => {
	async function openSheet(page: Page): Promise<Locator> {
		await menu(page).getByRole("button", { name: /^Mais/ }).click();
		const sheet = page.getByRole("dialog", { name: "Mais" });
		await expect(sheet).toBeVisible();
		return sheet;
	}

	test("the bar and the 'Mais' sheet reach every screen @phone-only", async ({
		page,
	}) => {
		await openHome(page);
		for (const label of DESTINATIONS.slice(0, PHONE_BAR)) {
			await entryOf(menu(page), "link", label).click();
			await expect(page).toHaveTitle(titleOf(label));
		}
		for (const label of DESTINATIONS.slice(PHONE_BAR)) {
			const sheet = await openSheet(page);
			await entryOf(sheet, "link", label).click();
			await expect(page).toHaveTitle(titleOf(label));
			await expect(sheet).toBeHidden();
		}
	});

	test("the sheet lists the other destinations, without 'Sair' @phone-only", async ({
		page,
	}) => {
		await openHome(page);
		await expect(menu(page).getByRole("link")).toHaveText(
			DESTINATIONS.slice(0, PHONE_BAR),
		);
		const sheet = await openSheet(page);
		const links = await sheet.getByRole("link").allInnerTexts();
		expect(links.map((text) => text.split("\n")[0].trim())).toEqual(
			DESTINATIONS.slice(PHONE_BAR),
		);
		// "Sair" stays in the header only, and the sheet does not start on it.
		await expect(sheet.getByRole("button", { name: "Sair" })).toHaveCount(0);
		await expect(sheet.getByRole("button", { name: "Fechar" })).toBeFocused();
		await sheet.getByRole("button", { name: "Fechar" }).click();
		await expect(sheet).toBeHidden();
	});

	test("the overdue count sits beside 'Mais' and beside 'Retornos' in the sheet @phone-only", async ({
		page,
	}) => {
		await openHome(page);
		const badge = `Retornos atrasados: ${OVERDUE}`;
		await expect(
			menu(page).getByRole("button", { name: /^Mais/ }),
		).toHaveAccessibleName(`Mais ${badge}`);
		const sheet = await openSheet(page);
		await expect(entryOf(sheet, "link", "Retornos")).toHaveAccessibleName(
			`Retornos ${badge}`,
		);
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
			.getByRole("link", { name: new RegExp(`^${partner}`) })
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
			await expect(
				page.getByRole("banner").getByRole("button", { name: "Sair" }),
			).toBeVisible();
			await expect(entryOf(menu(page), "link", "Início")).toBeVisible();
			// The tab says so too, with the clinic, as every screen of it.
			await expect(page).toHaveTitle(titleOf("Página não encontrada"));
		}
		await page.getByRole("link", { name: "Voltar ao início" }).click();
		await expect(page).toHaveTitle(titleOf("Início"));
	});
});
