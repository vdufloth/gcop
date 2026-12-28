import type { Locator, Page, TestInfo } from "@playwright/test";
import { receiptDialog } from "../support/appointment-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	openReceiptList,
	openRevenueForm,
	type RevenueFields,
	registerRevenue,
} from "../support/revenue-screen.ts";
import {
	expectDanger,
	expectRefused,
	notices,
	openScreen,
	sectionOf,
	uniqueName,
} from "../support/screen.ts";
import { settingsRow } from "../support/settings-screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Other revenue: money from a payer, outside any appointment, registered when
 * it arrives or before ("a receber"). Every test has a payer of its own.
 */

const SLUG = WORKSHOPS.otherRevenue.slug;

const openReceipts = (page: Page) => openReceiptList(page, SLUG);
const register = (page: Page, payer: string, fields: RevenueFields) =>
	registerRevenue(page, SLUG, payer, fields);

function expectedRow(page: Page, payer: string): Locator {
	return sectionOf(page, "Outras receitas a receber")
		.getByRole("listitem")
		.filter({ hasText: payer });
}

const payerOf = (testInfo: TestInfo) => uniqueName(testInfo, "Pagador Teste");

test("what already arrived goes straight to the receipts, with a payer registered on the way", async ({
	page,
}, testInfo) => {
	const payer = payerOf(testInfo);
	await register(page, payer, {
		amount: "2.000",
		description: "Horas de março",
		partner: "Parceira A",
		invoice: true,
	});
	await expect(page.getByText("Recebimento registrado.")).toBeVisible();
	await page.getByLabel("Filtrar por paciente ou pagador").fill(payer);
	await expect(page.getByText("1 recebimento no filtro")).toBeVisible();
	const table = page.getByRole("table", { name: "Recebimentos" });
	const cells = table.getByRole("row").nth(1).getByRole("cell");
	await expect(cells.nth(0)).toHaveText("15/03/2027");
	await expect(cells.nth(2)).toContainText("Horas de março");
	// 2.000,00: commission 40% = 800,00.
	await expect(cells.nth(5)).toHaveText("R$ 800,00");
	await expect(expectedRow(page, payer)).toHaveCount(0);
});

test("expected money is late after its date, and a partial payment keeps the rest @phone", async ({
	page,
}, testInfo) => {
	const payer = payerOf(testInfo);
	await register(page, payer, { amount: "500", expected: "2027-03-10" });
	await expect(page.getByText("Registrado em “A receber”.")).toBeVisible();
	const waiting = expectedRow(page, payer);
	await expect(waiting).toContainText("Atrasado, previsto para 10/03/2027");
	await expect(waiting).toContainText("R$ 500,00");

	await waiting.getByRole("button", { name: /^Recebi / }).click();
	const dialog = page.getByRole("dialog", { name: `Recebido de ${payer}` });
	await expect(dialog.getByLabel("Recebido em")).toHaveValue("2027-03-15");
	await expect(dialog.getByRole("checkbox")).toHaveCount(0);
	await dialog.getByLabel("Valor recebido").fill("350");
	await expect(dialog.getByLabel(/^Manter R\$\s150,00 a receber/)).toBeChecked();
	await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
	await expect(dialog).toBeHidden();

	await expect(expectedRow(page, payer)).toContainText("R$ 150,00");
	await page.getByLabel("Filtrar por paciente ou pagador").fill(payer);
	await expect(page.getByText("1 recebimento no filtro")).toBeVisible();
	await expect(page.getByRole("main")).toContainText("R$ 350,00");
});

test("giving up the rest leaves nothing expected; undoing brings the amount back", async ({
	page,
}, testInfo) => {
	const payer = payerOf(testInfo);
	await register(page, payer, { amount: "500", expected: "2027-03-20" });
	const waiting = expectedRow(page, payer);
	await expect(waiting).toContainText("Previsto para 20/03/2027");
	await waiting.getByRole("button", { name: /^Recebi / }).click();
	const dialog = page.getByRole("dialog", { name: `Recebido de ${payer}` });
	await dialog.getByLabel("Valor recebido").fill("480");
	await dialog.getByLabel(/^Manter R\$\s20,00 a receber/).uncheck();
	await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
	await expect(dialog).toBeHidden();
	await expect(waiting).toHaveCount(0);

	await page.getByLabel("Filtrar por paciente ou pagador").fill(payer);
	await page
		.getByRole("table", { name: "Recebimentos" })
		.getByRole("button", { name: /^Editar/ })
		.click();
	const edit = page.getByRole("dialog", { name: "Editar recebimento" });
	// What was received keeps its terms: they are shown, not offered.
	await expect(edit.getByLabel("Parceiro")).toHaveCount(0);
	await expect(edit).toContainText("Sem parceiro. Para mudar o parceiro");
	await edit.getByRole("button", { name: "Voltar para “A receber”…" }).click();
	const undo = page.getByRole("dialog", { name: "Voltar para “A receber”?" });
	const back = undo.getByRole("button", { name: "Voltar para “A receber”" });
	// It can be done again: not in the danger colour.
	await expectDanger(back, false);
	await back.click();
	await expect(undo).toBeHidden();
	await expect(waiting).toContainText("R$ 480,00");
	await expect(waiting).toContainText("Previsto para 20/03/2027");
	await expect(page.getByText("Nenhum recebimento com esses filtros.")).toBeVisible();
});

test("a mistyped year and an amount above the expected ask before saving", async ({
	page,
}, testInfo) => {
	const payer = payerOf(testInfo);
	await register(page, payer, { amount: "150", expected: "2027-03-20" });
	const waiting = expectedRow(page, payer);
	await waiting.getByRole("button", { name: /^Recebi / }).click();
	const dialog = page.getByRole("dialog", { name: `Recebido de ${payer}` });
	await dialog.getByLabel("Valor recebido").fill("5000");
	await dialog.getByLabel("Recebido em").fill("2028-12-01");
	await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
	await expect(dialog).toContainText("O valor passa do previsto (R$ 150,00).");
	await expect(dialog).toContainText("está a mais de um ano de hoje");
	await dialog.getByLabel("Recebido em").fill("2027-03-14");
	await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
	await dialog.getByRole("button", { name: "Salvar mesmo assim" }).click();
	await expect(dialog).toBeHidden();
	await expect(waiting).toHaveCount(0);
});

test("changing where the money comes from asks before throwing away what was typed", async ({
	page,
}) => {
	await openReceipts(page);
	const dialog = await openRevenueForm(page);
	await dialog.getByLabel("Valor", { exact: true }).fill("150");
	await dialog.getByRole("button", { name: "Atendimento", exact: true }).click();
	const question = page.getByRole("alertdialog", { name: "Descartar alterações?" });
	await question.getByRole("button", { name: "Continuar editando" }).click();
	await expect(dialog.getByLabel("Valor", { exact: true })).toHaveValue("150,00");
	await dialog.getByRole("button", { name: "Atendimento", exact: true }).click();
	await question.getByRole("button", { name: "Descartar" }).click();
	await expect(receiptDialog(page).getByLabel("Atendimento")).toBeVisible();
});

test("expected money is edited and deleted", async ({ page }, testInfo) => {
	const payer = payerOf(testInfo);
	await register(page, payer, { amount: "500", expected: "2027-04-10" });
	const waiting = expectedRow(page, payer);
	await waiting.getByRole("button", { name: /^Editar/ }).click();
	const edit = page.getByRole("dialog", { name: "Editar valor a receber" });
	await edit.getByLabel("Valor", { exact: true }).fill("620");
	await edit.getByLabel("Parceiro").selectOption({ label: "Parceira B" });
	await expect(edit.getByLabel("Comissão")).toHaveValue("25");
	await edit.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(waiting).toContainText("R$ 620,00");

	await waiting.getByRole("button", { name: /^Editar/ }).click();
	await expect(edit.getByLabel("Parceiro").locator("option:checked")).toHaveText(
		"Parceira B",
	);
	await edit.getByRole("button", { name: "Excluir…" }).click();
	const question = page.getByRole("dialog", { name: "Excluir valor a receber?" });
	await expect(question).toContainText(
		`R$ 620,00 de ${payer}, previsto para 10/04/2027.`,
	);
	const remove = question.getByRole("button", { name: "Excluir", exact: true });
	await expectDanger(remove);
	await remove.click();
	await expect(waiting).toHaveCount(0);
});

test("choosing “Novo pagador…” goes to the name, opening on it does not", async ({
	page,
}, testInfo) => {
	await openReceipts(page);
	const dialog = await openRevenueForm(page);
	const payer = dialog.getByLabel("Pagador");
	await payer.selectOption({ index: 0 });
	await expect(dialog.getByLabel("Nome do pagador")).toHaveCount(0);
	await payer.selectOption({ label: "Novo pagador…" });
	await expect(dialog.getByLabel("Nome do pagador")).toBeFocused();
	await dialog.getByLabel("Nome do pagador").fill(payerOf(testInfo));
});

test("money received in another month says which, and expected money does not", async ({
	page,
}, testInfo) => {
	const payer = payerOf(testInfo);
	await register(page, payer, { amount: "90", expected: "2027-05-10" });
	await expect(
		page.getByText("Registrado em “A receber”.", { exact: true }),
	).toBeVisible();
	await expectedRow(page, payer)
		.getByRole("button", { name: /^Recebi / })
		.click();
	const dialog = page.getByRole("dialog", { name: `Recebido de ${payer}` });
	await dialog.getByLabel("Recebido em").fill("2027-02-26");
	await dialog.getByRole("button", { name: "Registrar recebimento" }).click();
	await expect(dialog).toBeHidden();
	await notices(page)
		.filter({ hasText: "Recebimento registrado em fevereiro de 2027." })
		.getByRole("button", { name: "Ver o mês" })
		.click();
	await expect(page).toHaveURL(/month=2027-02/);
	await expect(page.getByRole("main")).toContainText(payer);
});

test("money still expected stays out of the month's summary", async ({
	page,
}, testInfo) => {
	const payer = payerOf(testInfo);
	await register(page, payer, { amount: "777", expected: "2027-08-10" });
	await openScreen(page, `/${SLUG}/resumo/2027-08`, "Resumo de agosto de 2027");
	const source = sectionOf(page, "Recebido por origem");
	await expect(source.getByRole("listitem").last()).toContainText("R$ 0,00");
});

test.describe("payers in the settings", () => {
	test("the old Contratos address opens their list", async ({ page }) => {
		await page.goto(`/${SLUG}/contratos`);
		await expect(page).toHaveURL(new RegExp(`/${SLUG}/configuracoes\\?tab=payers$`));
		await expect(page.getByRole("tab", { name: "Pagadores" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await expect(settingsRow(page, "Prefeitura Exemplo")).toBeVisible();
	});

	test("a payer is registered, renamed, and a repeated name is refused", async ({
		page,
	}, testInfo) => {
		const name = payerOf(testInfo);
		await openScreen(page, `/${SLUG}/configuracoes?tab=payers`, "Configurações");
		await page.getByRole("button", { name: "Novo pagador" }).click();
		const dialog = page.getByRole("dialog", { name: "Novo pagador" });
		await dialog.getByLabel("Nome", { exact: true }).fill(name);
		await dialog.getByLabel("Observações").fill("Contrata horas por mês.");
		await dialog.getByRole("button", { name: "Salvar" }).click();
		await expect(settingsRow(page, name)).toContainText("Contrata horas por mês.");

		await page.getByRole("button", { name: "Novo pagador" }).click();
		await dialog.getByLabel("Nome", { exact: true }).fill(name.toUpperCase());
		await dialog.getByRole("button", { name: "Salvar" }).click();
		await expectRefused(
			dialog.getByLabel("Nome", { exact: true }),
			"Já existe um pagador com esse nome.",
		);
		await dialog.getByRole("button", { name: "Cancelar" }).click();

		await page.getByRole("button", { name: `Editar ${name}` }).click();
		const edit = page.getByRole("dialog", { name: "Editar pagador" });
		await edit.getByLabel("Nome", { exact: true }).fill(`${name} Novo`);
		await edit.getByRole("button", { name: "Salvar" }).click();
		await expect(settingsRow(page, `${name} Novo`)).toBeVisible();
	});

	test("a deactivated payer leaves the form", async ({ page }, testInfo) => {
		const payer = payerOf(testInfo);
		await register(page, payer, { amount: "10" });
		await openScreen(page, `/${SLUG}/configuracoes?tab=payers`, "Configurações");
		await page.getByRole("switch", { name: `${payer}: ativo` }).click();
		await expect(page.getByText("Pagador desativado.")).toBeVisible();
		await openReceipts(page);
		const dialog = await openRevenueForm(page);
		const options = dialog.getByLabel("Pagador").getByRole("option");
		await expect(options.filter({ hasText: "Prefeitura Exemplo" })).toHaveCount(1);
		await expect(options.filter({ hasText: payer })).toHaveCount(0);
	});
});
