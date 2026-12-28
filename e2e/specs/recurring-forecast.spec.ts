import type { Page } from "@playwright/test";
import { CLINIC } from "../model/dataset.ts";
import { expect, test } from "../support/fixtures.ts";
import { recurringClinicOf } from "../support/recurring-data.ts";
import {
	clinicPath,
	notices,
	openScreen,
	recordRows,
	uniqueName,
} from "../support/screen.ts";

/*
 * "Gerar até…": the notice of recurring expenses not generated yet, the same on
 * the Fluxo de caixa and the Resumo (year and month), up to the last month the
 * app generates to (February 2032, five years from the suite's clock).
 */

const SCREENS = {
	cashFlow: (year: number) => ({
		path: `/fluxo-de-caixa?year=${year}`,
		title: "Fluxo de caixa",
	}),
	summary: (year: number) => ({ path: `/resumo?year=${year}`, title: "Resumo mensal" }),
	month: (year: number) => ({
		path: `/resumo/${year}-06`,
		title: `Resumo de junho de ${year}`,
	}),
};

const notice = (page: Page) =>
	page.getByRole("note").filter({ hasText: "se repetem todo mês" });
const generate = (page: Page) => page.getByRole("button", { name: /^Gerar até/ });

for (const [name, screenOf] of Object.entries(SCREENS)) {
	test(`${name}: says what is missing and how far it can go @phone`, async ({
		page,
	}) => {
		const open = async (year: number) => {
			const { path, title } = screenOf(year);
			await openScreen(page, clinicPath(CLINIC.slug, path), title);
		};
		// Generated when recorded: to the December of the next year.
		await open(2028);
		await expect(notice(page)).toHaveCount(0);
		await open(2029);
		await expect(notice(page)).toContainText("ainda não geradas até dezembro de 2029");
		await expect(generate(page)).toHaveText("Gerar até dezembro de 2029");
		await open(2032);
		await expect(notice(page)).toContainText(
			name === "month"
				? "só podem ser geradas até fevereiro de 2032: a previsão deste mês está incompleta"
				: "só podem ser geradas até fevereiro de 2032. Gere até lá; os meses seguintes continuarão sem elas.",
		);
		// June 2032 is out of reach; the year is so only in part.
		await expect(generate(page)).toHaveCount(name === "month" ? 0 : 1);
		await open(2035);
		await expect(notice(page)).toContainText(
			"só podem ser geradas até fevereiro de 2032",
		);
		await expect(generate(page)).toHaveCount(0);
	});
}

test("generating from the Resumo fills the year and takes the notice away", async ({
	page,
}, testInfo) => {
	const { slug } = recurringClinicOf(testInfo);
	const name = uniqueName(testInfo, "Seguro");
	await openScreen(page, clinicPath(slug, "/despesas"), "Despesas");
	await page.getByRole("button", { name: "Nova despesa" }).click();
	const dialog = page.getByRole("dialog", { name: "Nova despesa" });
	await dialog.getByLabel("Descrição", { exact: true }).fill(name);
	await dialog
		.getByLabel("Categoria", { exact: true })
		.selectOption("Limpeza e manutenção");
	await dialog.getByLabel("Valor", { exact: true }).fill("50,00");
	await dialog.getByLabel("Vencimento", { exact: true }).fill("2027-03-20");
	await dialog.getByLabel("Repete todo mês").check();
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();

	const ofName = recordRows(page).filter({ hasText: name });
	const december = clinicPath(slug, "/despesas?month=2029-12");
	await openScreen(page, december, "Despesas");
	await expect(page.getByText(/vencendo em dezembro de 2029/)).toBeVisible();
	await expect(ofName).toHaveCount(0);

	await openScreen(page, clinicPath(slug, "/resumo?year=2029"), "Resumo mensal");
	await generate(page).click();
	await expect(notices(page)).toContainText(/\d+ despesas? geradas?\./);
	await expect(notice(page)).toHaveCount(0);
	await openScreen(page, december, "Despesas");
	await expect(ofName).toHaveCount(1);
});
