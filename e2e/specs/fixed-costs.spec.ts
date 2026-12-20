import type { Locator, Page } from "@playwright/test";
import {
	type CostCell,
	cellsBetween,
	costRow,
	createCost,
	expectRowCells,
	fillCost,
	monthCell,
	openCostEditor,
	openFixedCosts,
} from "../support/fixed-costs-screen.ts";
import { expect, test } from "../support/fixtures.ts";
import { expectMonth, monthField, pickMonth, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Changing fixed costs, in the workshop clinic "oficina-custos". "Today" is
 * 15/03/2027: March is the current month, January and February are past.
 *
 * Every test creates its own item through the screen, with a name no other
 * test uses, so the file can be repeated on the same database and run in any
 * order. An item gets "history" by being created with a first month in the
 * past (the screen allows it), so nothing has to be seeded. For the same
 * reason the tests read only their own rows, never the totals of the clinic.
 */

const SLUG = WORKSHOPS.fixedCosts.slug;
const CONFLICT =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";

function typed(cells: CostCell[], month: number, amount: number): CostCell[] {
	return cells.map((cell, index) =>
		index + 1 === month ? { amount, source: "override" } : cell,
	);
}

/** The confirmation that pops up after a change. */
function toast(page: Page, message: string): Locator {
	return page.getByText(message, { exact: true });
}

async function save(dialog: Locator, label = "Salvar"): Promise<void> {
	await dialog.getByRole("button", { name: label, exact: true }).click();
}

/** Types the amount of one month of a grid row and waits for the dialog to close. */
async function typeMonth(row: Locator, month: string, amount: string): Promise<void> {
	await monthCell(row, month).click();
	const dialog = row.page().getByRole("dialog");
	await dialog.getByLabel("Valor do mês").fill(amount);
	await save(dialog);
	await expect(dialog).toBeHidden();
}

/** Leaves the item dialog by "Encerrar…" and answers the dialog that asks the month. */
async function openEnding(row: Locator, exit: string, name: string): Promise<Locator> {
	const editor = await openCostEditor(row);
	await editor.getByRole("button", { name: exit, exact: true }).click();
	const dialog = row.page().getByRole("dialog", { name: `Encerrar “${name}”` });
	await expect(dialog).toBeVisible();
	return dialog;
}

test.describe("creating", () => {
	test("the form proposes the current month and says what is missing", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Novo");
		await openFixedCosts(page, SLUG);
		await page.getByRole("button", { name: "Novo custo" }).click();
		const dialog = page.getByRole("dialog", { name: "Novo custo fixo" });
		await expectMonth(dialog, "Conta a partir de", "2027-03");
		await expectMonth(dialog, "Último mês (opcional)", "");

		await save(dialog);
		await expect(dialog.getByRole("alert")).toHaveText("Informe a descrição.");
		await fillCost(dialog, { description: name, standard: "abc" });
		await save(dialog);
		await expect(dialog.getByRole("alert")).toHaveText("Valor padrão inválido.");
		// The first month cannot be left empty: it is two lists with no blank choice.
		await fillCost(dialog, { standard: "123,45" });
		await pickMonth(dialog, "Último mês (opcional)", "2027-01");
		await save(dialog);
		await expect(dialog.getByRole("alert")).toHaveText(
			"O último mês (janeiro de 2027) não pode ser anterior ao primeiro (março de 2027).",
		);
		await expect(costRow(page, name)).toHaveCount(0);

		await pickMonth(dialog, "Último mês (opcional)", "2027-10");
		await fillCost(dialog, { category: "Categoria Nova" });
		await save(dialog);
		await expect(toast(page, "Custo fixo cadastrado.")).toBeVisible();
		const row = costRow(page, name);
		await expect(row).toContainText(
			"Categoria Nova · mar/27 a out/27 · padrão R$ 123,45",
		);
		await expectRowCells(row, cellsBetween(12345, 3, 10));
	});

	test("description and category count near their limits and refuse more, nothing cut", async ({
		page,
	}) => {
		await openFixedCosts(page, SLUG);
		await page.getByRole("button", { name: "Novo custo" }).click();
		const dialog = page.getByRole("dialog", { name: "Novo custo fixo" });
		const description = dialog.getByLabel("Descrição");
		await description.fill("a".repeat(100));
		await expect(
			dialog.getByText("100 de 120 caracteres", { exact: true }),
		).toBeVisible();
		await description.fill("a".repeat(125));
		// Kept whole: the field does not cut what was typed or pasted.
		await expect(description).toHaveValue("a".repeat(125));
		await expect(
			dialog.getByText("125 de 120 caracteres: encurte o texto em 5."),
		).toBeVisible();
		await expect(description).toHaveAttribute("aria-invalid", "true");
		const category = dialog.getByLabel("Categoria");
		await category.fill("c".repeat(61));
		await expect(
			dialog.getByText("61 de 60 caracteres: encurte o texto em 1."),
		).toBeVisible();
		// One save names every field past its limit and goes to the first one.
		await description.blur();
		await save(dialog);
		await expect(dialog.getByRole("alert").first()).toHaveText(
			"A descrição deve ter no máximo 120 caracteres. A categoria deve ter no máximo 60 caracteres.",
		);
		await expect(description).toBeFocused();

		await description.fill("Custo com nome curto");
		await expect(dialog.getByText(/de 120 caracteres/)).toHaveCount(0);
		await save(dialog);
		await expect(dialog.getByRole("alert").first()).toHaveText(
			"A categoria deve ter no máximo 60 caracteres.",
		);
		await expect(category).toBeFocused();
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(dialog).toBeHidden();
	});

	test("on a 360×640 screen the item dialog scrolls and its buttons stay in sight @phone-only", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 360, height: 640 });
		await openFixedCosts(page, SLUG);
		await page.getByRole("button", { name: "Novo custo" }).click();
		const dialog = page.getByRole("dialog", { name: "Novo custo fixo" });
		await expect(dialog.getByRole("button", { name: "Salvar" })).toBeInViewport();
		await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeInViewport();
		// The last field is below the fold, and the buttons stay while it is reached.
		const last = monthField(dialog, "Último mês (opcional)");
		await last.scrollIntoViewIfNeeded();
		await expect(last).toBeInViewport();
		await expect(dialog.getByRole("button", { name: "Salvar" })).toBeInViewport();
		// The close button is a 44 px target on a phone.
		const close = await dialog.getByRole("button", { name: "Fechar" }).boundingBox();
		expect(close?.height).toBeGreaterThanOrEqual(44);
		await dialog.getByRole("button", { name: "Cancelar" }).click();
	});

	test("an item without standard amount waits for a typed month", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Variável");
		await openFixedCosts(page, SLUG);
		await createCost(page, { description: name });
		const apart = page.getByRole("region", { name: "Sem valor em 2027" });
		const item = apart.getByRole("listitem").filter({ hasText: name });
		await expect(item).toContainText("(desde mar/27 · sem valor padrão)");
		await item.getByRole("button", { name: "Digitar valor de março" }).click();
		const dialog = page.getByRole("dialog", { name });
		await expect(dialog).toContainText(
			"Este item não tem valor padrão. Deixe vazio para não contar neste mês.",
		);
		await dialog.getByLabel("Valor do mês").fill("77,70");
		await save(dialog);
		await expectRowCells(costRow(page, name), typed(cellsBetween(0, 13), 3, 7770));
		await expect(item).toHaveCount(0);
	});
});

test.describe("amount of one month", () => {
	test("a typed amount replaces the standard one until it is taken back", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Mensal");
		const standard = cellsBetween(10000, 3);
		await openFixedCosts(page, SLUG);
		await createCost(page, { description: name, standard: "100" });
		const row = costRow(page, name);
		await expect(monthCell(row, "2027-04")).toHaveAccessibleName(
			`${name}, abril de 2027: R$ 100,00, valor padrão. Alterar`,
		);

		await monthCell(row, "2027-04").click();
		const dialog = page.getByRole("dialog", { name });
		await expect(dialog).toContainText("Valor de abril de 2027");
		await expect(dialog).toContainText(
			"Valor padrão: R$ 100,00. Deixe vazio para usar o padrão.",
		);
		await expect(
			dialog.getByRole("button", { name: "Voltar ao valor padrão" }),
		).toBeHidden();
		await dialog.getByLabel("Valor do mês").fill("x");
		await save(dialog);
		await expect(dialog.getByRole("alert")).toHaveText("Valor inválido.");
		await dialog.getByLabel("Valor do mês").fill("150,50");
		await save(dialog);
		await expect(toast(page, "Valor do mês salvo.")).toBeVisible();
		await expectRowCells(row, typed(standard, 4, 15050));
		await expect(monthCell(row, "2027-04")).toHaveAccessibleName(
			`${name}, abril de 2027: R$ 150,50, valor digitado. Alterar`,
		);

		await monthCell(row, "2027-04").click();
		await expect(dialog.getByLabel("Valor do mês")).toHaveValue("150,50");
		await dialog.getByRole("button", { name: "Voltar ao valor padrão" }).click();
		await expect(toast(page, "Mês de volta ao valor padrão.")).toBeVisible();
		await expectRowCells(row, standard);
	});

	test("a typed amount counts outside the item's period, and zero is an amount", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Fora");
		await openFixedCosts(page, SLUG);
		await createCost(page, { description: name, standard: "100" });
		const row = costRow(page, name);
		await monthCell(row, "2027-01").click();
		await expect(page.getByRole("dialog", { name })).toContainText(
			"Fora do período do item (desde mar/27): deixe vazio para não contar em janeiro de 2027.",
		);
		await page
			.getByRole("dialog", { name })
			.getByRole("button", { name: "Cancelar" })
			.click();
		await typeMonth(row, "2027-01", "40");
		await typeMonth(row, "2027-05", "0");
		await expectRowCells(row, typed(typed(cellsBetween(10000, 3), 1, 4000), 5, 0));
	});

	test("on the phone, tapping an item types the month shown @phone-only", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Celular");
		await openFixedCosts(page, SLUG);
		await createCost(page, { description: name, standard: "100" });
		const line = page.getByRole("listitem").filter({ hasText: name });
		await expect(line).toContainText("R$ 100,00padrão");
		await line.getByRole("button", { name: new RegExp(`^${name}`) }).click();
		const dialog = page.getByRole("dialog", { name });
		await expect(dialog).toContainText("Valor de março de 2027");
		await dialog.getByLabel("Valor do mês").fill("180");
		await save(dialog);
		await expect(line).toContainText("R$ 180,00valor do mês");
	});
});

/** An item of R$ 100,00 a month since January 2026: it counted in past months. */
async function createCostWithHistory(page: Page, name: string): Promise<Locator> {
	await openFixedCosts(page, SLUG);
	await createCost(page, { description: name, standard: "100", from: "2026-01" });
	const row = costRow(page, name);
	await expectRowCells(row, cellsBetween(10000, 1));
	return row;
}

test.describe("new standard amount", () => {
	test('"a partir de" keeps the past months and adds a second row', async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Sucessor");
		const row = await createCostWithHistory(page, name);
		const dialog = await openCostEditor(row);
		await expect(monthField(dialog, "Novo valor vale a partir de")).toBeHidden();
		await fillCost(dialog, { standard: "150" });
		await expectMonth(dialog, "Novo valor vale a partir de", "2027-03");
		await expect(dialog).toContainText(
			"Os meses anteriores continuam como estão (R$ 100,00).",
		);
		await save(dialog);
		await expect(toast(page, "Custo fixo salvo.")).toBeVisible();

		await expect(costRow(page, name)).toHaveCount(2);
		const before = costRow(page, name, "jan/26 a fev/27 · padrão R$ 100,00");
		const after = costRow(page, name, "desde mar/27 · padrão R$ 150,00");
		await expectRowCells(before, cellsBetween(10000, 1, 2));
		await expectRowCells(after, cellsBetween(15000, 3));
	});

	test("a future month splits there, and the typed months follow the new row", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Futuro");
		const row = await createCostWithHistory(page, name);
		await typeMonth(row, "2027-02", "90");
		await typeMonth(row, "2027-08", "210");
		const dialog = await openCostEditor(row);
		await fillCost(dialog, { standard: "160" });
		await pickMonth(dialog, "Novo valor vale a partir de", "2027-06");
		await save(dialog);
		await expect(costRow(page, name)).toHaveCount(2);
		const before = costRow(page, name, "jan/26 a mai/27 · padrão R$ 100,00");
		const after = costRow(page, name, "desde jun/27 · padrão R$ 160,00");
		await expectRowCells(before, typed(cellsBetween(10000, 1, 5), 2, 9000));
		await expectRowCells(after, typed(cellsBetween(16000, 6), 8, 21000));
	});

	test("reaching past months saves nothing until confirmed", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Passado");
		const row = await createCostWithHistory(page, name);
		const dialog = await openCostEditor(row);
		await fillCost(dialog, { standard: "130" });
		await pickMonth(dialog, "Novo valor vale a partir de", "2027-01");
		await save(dialog);
		const warning = dialog.getByRole("alert");
		await expect(warning).toContainText("Esta alteração muda meses já passados.");
		await expect(warning).toContainText(
			"Isto muda 2 meses já passados: o Resumo desses meses muda junto.",
		);
		await expect(warning).toContainText(
			"Nada foi salvo ainda. Para confirmar, use “Salvar e mudar meses passados”.",
		);
		const confirm = dialog.getByRole("button", {
			name: "Salvar e mudar meses passados",
		});
		await expect(confirm).toBeVisible();

		// Nothing was written: another look at the same clinic still has one row.
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await page.reload();
		await expectRowCells(costRow(page, name), cellsBetween(10000, 1));

		// Changing the form makes the question stale: it is asked again.
		const again = await openCostEditor(costRow(page, name));
		await fillCost(again, { standard: "130" });
		await pickMonth(again, "Novo valor vale a partir de", "2027-01");
		await save(again);
		await expect(confirm).toBeVisible();
		await pickMonth(again, "Novo valor vale a partir de", "2027-02");
		await expect(confirm).toBeHidden();
		await save(again);
		await expect(again.getByRole("alert")).toContainText(
			"Isto muda 1 mês já passado: o Resumo desse mês muda junto.",
		);
		await save(again, "Salvar e mudar meses passados");
		await expect(again).toBeHidden();
		const before = costRow(page, name, "jan/26 a jan/27 · padrão R$ 100,00");
		const after = costRow(page, name, "desde fev/27 · padrão R$ 130,00");
		await expectRowCells(before, cellsBetween(10000, 1, 1));
		await expectRowCells(after, cellsBetween(13000, 2));
	});
});

test.describe("ending and deleting", () => {
	test("ending from a coming month leaves the earlier months alone", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Encerrado");
		const row = await createCostWithHistory(page, name);
		await typeMonth(row, "2027-02", "90");
		await typeMonth(row, "2027-05", "70");
		const kept = typed(cellsBetween(10000, 1, 3), 2, 9000);

		const ending = await openEnding(row, "Encerrar…", name);
		await expect(ending).toContainText(
			"A partir do mês escolhido este custo deixa de contar.",
		);
		await expectMonth(ending, "Deixa de contar a partir de", "2027-03");
		await pickMonth(ending, "Deixa de contar a partir de", "2027-04");
		await save(ending, "Encerrar");
		await expect(toast(page, "Custo fixo encerrado.")).toBeVisible();
		await expect(row).toContainText("jan/26 a mar/27 · padrão R$ 100,00");
		// May's typed amount went with the months that no longer count.
		await expectRowCells(row, kept);
	});

	test("an ended item is only ended earlier, and a past month asks first", async ({
		page,
		openBrowser,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Antes");
		const row = await createCostWithHistory(page, name);
		await typeMonth(row, "2027-02", "90");
		const first = await openEnding(row, "Encerrar…", name);
		await pickMonth(first, "Deixa de contar a partir de", "2027-04");
		await save(first, "Encerrar");
		await expect(row).toContainText("jan/26 a mar/27");

		const editor = await openCostEditor(row);
		await expect(editor.getByRole("button", { name: "Encerrar…" })).toBeHidden();
		await editor.getByRole("button", { name: "Cancelar" }).click();
		const ending = await openEnding(row, "Encerrar antes…", name);
		await expect(ending).toContainText(
			"Este custo já está encerrado: conta até março de 2027. Aqui só é possível encerrar antes disso.",
		);
		await expect(ending).toContainText(
			"Até março de 2027, o último mês em que ele conta hoje.",
		);
		// Months after the last one it counts cannot be chosen.
		const from = monthField(ending, "Deixa de contar a partir de");
		await expect(from.getByRole("option", { name: "Abril" })).toBeDisabled();
		await expect(from.getByRole("option", { name: "Março" })).toBeEnabled();
		await pickMonth(ending, "Deixa de contar a partir de", "2027-02");
		await save(ending, "Encerrar");
		await expect(ending.getByRole("alert")).toContainText(
			"Isto muda 1 mês já passado: o Resumo desse mês muda junto. 1 valor digitado em mês já passado será apagado.",
		);
		// Nothing was written yet: another tab still sees the item ending in March.
		const other = await openBrowser();
		await openFixedCosts(other, SLUG);
		await expect(costRow(other, name)).toContainText("jan/26 a mar/27");
		await save(ending, "Encerrar e mudar meses passados");
		await expect(ending).toBeHidden();
		await expect(row).toContainText("jan/26 a jan/27 · padrão R$ 100,00");
		await expectRowCells(row, cellsBetween(10000, 1, 1));
	});

	test("an item without history is deleted; one with history is not", async ({
		page,
	}, testInfo) => {
		const fresh = uniqueName(testInfo, "Custo Recente");
		const old = uniqueName(testInfo, "Custo Antigo");
		const oldRow = await createCostWithHistory(page, old);
		await createCost(page, { description: fresh, standard: "50" });

		const blocked = await openCostEditor(oldRow);
		await blocked.getByRole("button", { name: "Excluir…" }).click();
		const notice = page.getByRole("dialog", {
			name: "Este custo não pode ser excluído",
		});
		await expect(notice).toContainText(
			`“${old}” já conta em meses anteriores ao atual; excluir mudaria o resumo desses meses. Use “Encerrar” para ele deixar de contar daqui para frente.`,
		);
		await expect(notice.getByRole("button", { name: "Excluir" })).toHaveCount(0);
		await notice.getByRole("button", { name: "Fechar" }).last().click();
		await expect(notice).toBeHidden();

		const editor = await openCostEditor(costRow(page, fresh));
		await editor.getByRole("button", { name: "Excluir…" }).click();
		const question = page.getByRole("dialog", { name: `Excluir “${fresh}”?` });
		await expect(question).toContainText("Nenhum mês anterior ao atual muda.");
		await save(question, "Excluir");
		await expect(toast(page, "Custo fixo excluído.")).toBeVisible();
		await expect(costRow(page, fresh)).toHaveCount(0);
		await expect(oldRow).toBeVisible();
	});
});

test.describe("leaving the form", () => {
	test("something typed asks before being thrown away", async ({ page }, testInfo) => {
		const name = uniqueName(testInfo, "Custo Rascunho");
		await openFixedCosts(page, SLUG);
		await createCost(page, { description: name, standard: "100" });
		const dialog = await openCostEditor(costRow(page, name));
		await fillCost(dialog, { description: `${name} alterado` });
		await page.keyboard.press("Escape");
		const question = dialog.getByRole("alertdialog", { name: "Descartar alterações?" });
		await expect(question).toBeVisible();
		await question.getByRole("button", { name: "Continuar editando" }).click();
		await expect(dialog.getByLabel("Descrição")).toHaveValue(`${name} alterado`);

		// "Encerrar…" and "Excluir…" leave through the same question.
		await dialog.getByRole("button", { name: "Excluir…" }).click();
		await question.getByRole("button", { name: "Descartar" }).click();
		const deletion = page.getByRole("dialog", { name: `Excluir “${name}”?` });
		await deletion.getByRole("button", { name: "Cancelar" }).click();
		await expect(deletion).toBeHidden();
		await expect(costRow(page, name)).toHaveCount(1);
		await expect(page.getByText(`${name} alterado`)).toHaveCount(0);
	});

	test("an edit over a copy changed in another tab is refused", async ({
		page,
		openBrowser,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Custo Disputado");
		await openFixedCosts(page, SLUG);
		await createCost(page, { description: name, standard: "100" });
		const stale = await openCostEditor(costRow(page, name));

		const other = await openBrowser();
		await openFixedCosts(other, SLUG);
		const theirs = await openCostEditor(costRow(other, name));
		await fillCost(theirs, { category: "Outra Aba" });
		await save(theirs);
		await expect(costRow(other, name)).toContainText("Outra Aba");

		await fillCost(stale, { category: "Esta Aba" });
		await save(stale);
		await expect(stale.getByRole("alert")).toContainText(CONFLICT);
		await stale.getByRole("button", { name: "Recarregar" }).click();
		await expect(stale).toBeHidden();
		await expect(costRow(page, name)).toContainText("Outra Aba");
	});
});
