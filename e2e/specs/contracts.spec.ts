import type { Locator, Page } from "@playwright/test";
import {
	expectEntryPage,
	expectForecast,
	fillEntry,
	interactive,
	openReady,
} from "../support/entry-screens.ts";
import { BUSY_PAYER } from "../support/entry-workshop-data.ts";
import { expect, test } from "../support/fixtures.ts";
import { escapeRegExp, figureOf, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * "Contratos e outras receitas": the payers and the contract entries made
 * from their cards. Every test that writes has a payer of its own.
 */

const SLUG = WORKSHOPS.contracts.slug;

async function openContracts(page: Page): Promise<void> {
	await openReady(page, `/${SLUG}/contratos`, "Contratos e outras receitas");
}

/**
 * The card of a payer: the list item that carries its name as a heading. The
 * "Inativo" badge is part of that heading.
 */
function payerCard(page: Page, name: string): Locator {
	const title = page.getByRole("heading", {
		name: new RegExp(`^${escapeRegExp(name)}( Inativo)?$`),
	});
	return page.getByRole("main").getByRole("listitem").filter({ has: title });
}

async function registerPayer(page: Page, name: string, notes = ""): Promise<void> {
	await page.getByRole("button", { name: "Novo pagador" }).click();
	const dialog = page.getByRole("dialog", { name: "Novo pagador" });
	await dialog.getByLabel("Nome").fill(name);
	await dialog.getByLabel("Observações").fill(notes);
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();
	await expect(payerCard(page, name)).toBeVisible();
}

/** From a payer's card to the entry form, saved with the fields given. */
async function addContract(
	page: Page,
	payer: string,
	fields: { description: string; hours?: string; amount: string },
): Promise<void> {
	await payerCard(page, payer).getByRole("link", { name: "Novo lançamento" }).click();
	await expect(page.getByRole("heading", { name: "Novo lançamento" })).toBeVisible();
	await fillEntry(page, fields);
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expectEntryPage(page, payer);
}

test.describe("payers", () => {
	test("a payer is registered, renamed, and a repeated name is refused", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Pagador Ação");
		await openContracts(page);
		await registerPayer(page, name, "Contrata horas por mês.");
		await expect(page.getByText("Pagador cadastrado.")).toBeVisible();
		const card = payerCard(page, name);
		await expect(card).toContainText("Contrata horas por mês.");
		await expect(card).toContainText("Nenhum lançamento.");

		// Same name in another case and without the accents: still the same name.
		await page.getByRole("button", { name: "Novo pagador" }).click();
		const dialog = page.getByRole("dialog", { name: "Novo pagador" });
		await dialog.getByLabel("Nome").fill(name.toUpperCase().replace("ÇÃ", "CA"));
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(dialog.getByRole("alert")).toContainText(
			"Já existe um pagador com esse nome.",
		);
		await dialog.getByRole("button", { name: "Cancelar" }).click();

		const renamed = `${name} Renomeado`;
		await card.getByRole("button", { name: `Editar ${name}` }).click();
		const edit = page.getByRole("dialog", { name: "Editar pagador" });
		await expect(edit.getByLabel("Nome")).toHaveValue(name);
		await edit.getByLabel("Nome").fill(renamed);
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(page.getByText("Pagador salvo.")).toBeVisible();
		await expect(payerCard(page, renamed)).toContainText("Contrata horas por mês.");
		await expect(payerCard(page, name)).toHaveCount(0);
	});

	test("a deactivated payer keeps its card and leaves the entry form", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Pagador Pausado");
		await openContracts(page);
		await registerPayer(page, name);
		const card = payerCard(page, name);
		const active = card.getByRole("switch", { name: `${name}: ativo` });
		await active.click();
		await expect(card.getByText("Inativo", { exact: true })).toBeVisible();
		await expect(card.getByRole("link", { name: "Novo lançamento" })).toHaveCount(0);

		await openReady(page, `/${SLUG}/lancamentos/novo?kind=contract`, "Novo lançamento");
		const options = page.getByLabel("Pagador").getByRole("option");
		await expect(options.filter({ hasText: BUSY_PAYER })).toHaveCount(1);
		await expect(options.filter({ hasText: name })).toHaveCount(0);

		await openContracts(page);
		await active.click();
		await expect(card.getByText("Inativo", { exact: true })).toHaveCount(0);
		await expect(card.getByRole("link", { name: "Novo lançamento" })).toBeVisible();
	});
});

test.describe("contract entries", () => {
	test("the card's shortcut opens the form as a contract of that payer, without partner or invoice", async ({
		page,
	}, testInfo) => {
		const payer = uniqueName(testInfo, "Pagador Atalho");
		await openContracts(page);
		await registerPayer(page, payer);
		await payerCard(page, payer).getByRole("link", { name: "Novo lançamento" }).click();
		await expect(page.getByRole("heading", { name: "Novo lançamento" })).toBeVisible();
		await interactive(page.getByRole("button", { name: "Salvar", exact: true }));

		await expect(page.getByLabel("Tipo")).toHaveValue("contract");
		const chosen = page.getByLabel("Pagador").getByRole("option", { selected: true });
		await expect(chosen).toHaveText(payer);
		await expect(page.getByLabel("Parceiro", { exact: true })).toHaveValue("");
		await expect(
			page.getByRole("switch", { name: "Com nota fiscal" }),
		).not.toBeChecked();
		// A contract has a payer, not a patient.
		await expect(page.getByLabel("Paciente", { exact: true })).toHaveCount(0);

		await fillEntry(page, {
			description: "Horas de março",
			hours: "abc",
			amount: "1.500",
			invoice: true,
		});
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(
			page.getByText("Horas inválidas. Use 20, 1,5 ou 1:30 (no máximo 744 horas)."),
		).toBeVisible();

		await fillEntry(page, { hours: "20" });
		await page.getByRole("button", { name: "Salvar", exact: true }).click();
		await expectEntryPage(page, payer);
		await expect(page.getByText("Contrato / outra receita · 15/03/2027")).toBeVisible();
		await expect(figureOf(page, "Pagador")).toHaveText(payer);
		await expect(figureOf(page, "Descrição")).toHaveText("Horas de março");
		await expect(figureOf(page, "Horas")).toHaveText("20 h");
		// 6% of 1.500,00 with invoice and nobody to pay a commission to.
		await expectForecast(page, {
			taxLabel: "Imposto (6%)",
			tax: "R$ 90,00",
			commissionLabel: "Comissão (0%)",
			commission: "R$ 0,00",
			transfer: "R$ 0,00",
			profit: "R$ 1.410,00",
		});
		// Follow-ups belong to appointments.
		await expect(page.getByRole("button", { name: "Agendar retorno" })).toHaveCount(0);
	});

	test("hours are accepted as 20, 1,5 or 1:30 and the card lists the entries", async ({
		page,
	}, testInfo) => {
		const payer = uniqueName(testInfo, "Pagador Horas");
		await openContracts(page);
		await registerPayer(page, payer);
		await addContract(page, payer, {
			description: "Uma hora e meia",
			hours: "1,5",
			amount: "100",
		});
		await expect(figureOf(page, "Horas")).toHaveText("1,5 h");

		await openContracts(page);
		await addContract(page, payer, {
			description: "Noventa minutos",
			hours: "1:30",
			amount: "200",
		});
		await expect(figureOf(page, "Horas")).toHaveText("1,5 h");

		await openContracts(page);
		await addContract(page, payer, { description: "Sem horas", amount: "300" });
		await expect(figureOf(page, "Horas")).toHaveText("—");

		await openContracts(page);
		// On the payer's own card the name would only repeat: the row says what it was.
		const rows = payerCard(page, payer).getByRole("listitem");
		await expect(rows).toHaveCount(3);
		await expect(rows.filter({ hasText: "Uma hora e meia" })).toContainText(
			"R$ 100,00",
		);
		await expect(rows.filter({ hasText: "Noventa minutos" })).toContainText(
			"R$ 200,00",
		);
		await rows.filter({ hasText: "Sem horas" }).getByRole("link").click();
		await expectEntryPage(page, payer);
	});

	test('a card shows the five most recent entries and "Ver todos" brings the rest @phone', async ({
		page,
	}) => {
		await openContracts(page);
		const rows = payerCard(page, BUSY_PAYER).getByRole("listitem");
		await expect(rows).toHaveCount(5);
		// Six seeded, one a month from January to June 2026: January is the one left out.
		await expect(rows.first()).toContainText("10/06/2026");
		await expect(rows.filter({ hasText: "10/01/2026" })).toHaveCount(0);

		await payerCard(page, BUSY_PAYER)
			.getByRole("button", { name: "Ver todos" })
			.click();
		await expect(rows).toHaveCount(6);
		await expect(rows.last()).toContainText("10/01/2026");
		await expect(
			payerCard(page, BUSY_PAYER).getByRole("button", { name: "Ver todos" }),
		).toHaveCount(0);
	});
});
