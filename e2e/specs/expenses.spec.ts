import type { Page } from "@playwright/test";
import {
	allExpenses,
	type ExpenseInstance,
	expenseStatus,
	expensesDueIn,
	monthSummary,
} from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, EXPENSE_CATEGORIES, TODAY } from "../model/dataset.ts";
import { brl } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import { ZERO_EXPENSES, ZERO_EXPENSES_MONTH } from "../support/recurring-data.ts";
import {
	clinicPath,
	expectDanger,
	expectNoticeOffTheBar,
	expectRefused,
	figureOf,
	monthField,
	notices,
	openScreen,
	pickMonth,
	recordRows,
	uniqueName,
} from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Despesas: the month's list against the calculator (read-only on
 * "exemplo"), then creating, paying, recurring and ending in the workshop.
 */

const STATUS_TEXT = { paid: "Paga", due: "A pagar", overdue: "Vencida" } as const;
const WORKSHOP = WORKSHOPS.expenses.slug;

interface NewExpense {
	amount: string;
	due: string;
	repeats?: boolean;
}

/** Registers an expense from the list on the screen. */
async function registerExpense(
	page: Page,
	name: string,
	{ amount, due, repeats }: NewExpense,
): Promise<void> {
	await page.getByRole("button", { name: "Nova despesa" }).click();
	const dialog = page.getByRole("dialog", { name: "Nova despesa" });
	await dialog.getByLabel("Descrição", { exact: true }).fill(name);
	await dialog
		.getByLabel("Categoria", { exact: true })
		.selectOption("Limpeza e manutenção");
	await dialog.getByLabel("Valor", { exact: true }).fill(amount);
	await dialog.getByLabel("Vencimento", { exact: true }).fill(due);
	if (repeats) await dialog.getByLabel("Repete todo mês").check();
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();
}

async function openExpenses(page: Page, slug: string, query = ""): Promise<void> {
	await openScreen(page, clinicPath(slug, `/despesas${query}`), "Despesas");
}

const total = (expenses: ExpenseInstance[]) =>
	expenses.reduce((sum, expense) => sum + expense.amount, 0);

test.describe("the month's expenses", () => {
	for (const month of ["2027-02", CURRENT_MONTH]) {
		test(`${month}: every expense due, its situation and the totals @phone`, async ({
			page,
		}) => {
			const expected = expensesDueIn(month);
			await openExpenses(page, CLINIC.slug, `?month=${month}`);

			await expect(figureOf(page, "Despesas")).toHaveText(brl(total(expected)));
			const paid = expected.filter((expense) => expense.paid !== null);
			await expect(figureOf(page, "Pagas")).toHaveText(brl(total(paid)));
			await expect(figureOf(page, "A pagar")).toHaveText(
				brl(total(expected) - total(paid)),
			);
			await expect(recordRows(page)).toHaveCount(expected.length);
			for (const expense of expected) {
				const row = recordRows(page).filter({ hasText: expense.description });
				await expect(row.first()).toContainText(STATUS_TEXT[expenseStatus(expense)]);
				await expect(row.first()).toContainText(brl(expense.amount));
			}
		});
	}

	test("what is only in the cash flow is marked, and explains the difference to the Resumo @phone", async ({
		page,
	}) => {
		const month = "2027-02";
		const guide = expensesDueIn(month).filter(
			(expense) => EXPENSE_CATEGORIES[expense.category]?.kind === "cash_only",
		);
		expect(guide).toHaveLength(1);
		// The rule itself: the rest is the Resumo's "Despesas" of the month.
		expect(total(expensesDueIn(month)) - total(guide)).toBe(
			monthSummary(month).expenses,
		);
		await openExpenses(page, CLINIC.slug, `?month=${month}`);
		const marked = recordRows(page).filter({ hasText: "Só no caixa" });
		await expect(marked).toHaveCount(1);
		await expect(marked).toContainText(guide[0]?.description ?? "");
		await expect(
			page.getByText(/do total é “só no caixa”: não desconta do lucro do Resumo\./),
		).toContainText(brl(total(guide)));
		await openExpenses(page, CLINIC.slug, `?month=${CURRENT_MONTH}`);
		await expect(page.getByText(/só no caixa/i)).toHaveCount(0);
	});

	test("the first expense is in sight on opening a phone @phone-only", async ({
		page,
	}) => {
		await openExpenses(page, CLINIC.slug);
		const first = await recordRows(page).first().boundingBox();
		expect(first?.y).toBeLessThan(560);
		const labels = ["Despesas", "Pagas", "A pagar"];
		const tops = await Promise.all(
			labels.map(async (label) => (await figureOf(page, label).boundingBox())?.y),
		);
		expect(new Set(tops).size).toBe(1);
	});

	test("warns of overdue expenses of other months and filters by situation", async ({
		page,
	}) => {
		const elsewhere = allExpenses().filter(
			(expense) =>
				expenseStatus(expense) === "overdue" && !expense.due.startsWith(CURRENT_MONTH),
		);
		const overdueNow = expensesDueIn(CURRENT_MONTH).filter(
			(expense) => expenseStatus(expense) === "overdue",
		);
		await openExpenses(page, CLINIC.slug);

		const note = page.getByRole("note").filter({ hasText: "em outros meses" });
		const word = elsewhere.length === 1 ? "despesa vencida" : "despesas vencidas";
		await expect(note).toContainText(`${elsewhere.length} ${word}`);
		await expect(note).toContainText(brl(total(elsewhere)));

		await page.getByLabel("Filtrar por situação").selectOption("Vencida");
		await expect(recordRows(page)).toHaveCount(overdueNow.length);
		await expect(figureOf(page, "Despesas")).toHaveText(brl(total(overdueNow)));
	});
});

test.describe("in the workshop", () => {
	test("a one-off expense: create, pay another amount, undo the payment, delete", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Conta de Luz");
		await openExpenses(page, WORKSHOP);
		await page.getByRole("button", { name: "Nova despesa" }).click();
		const dialog = page.getByRole("dialog", { name: "Nova despesa" });
		await dialog.getByLabel("Descrição", { exact: true }).fill(name);
		await dialog
			.getByLabel("Categoria", { exact: true })
			.selectOption("Energia e água");
		await dialog.getByLabel("Valor", { exact: true }).fill("100,00");
		await dialog.getByLabel("Vencimento", { exact: true }).fill("2027-03-12");
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();

		const row = recordRows(page).filter({ hasText: name });
		await expect(row).toContainText("Vencida");
		await expect(row).toContainText(brl(10000));

		await row.getByRole("button", { name: `Pagar ${name}` }).click();
		const pay = page.getByRole("dialog", { name: `Pagar “${name}”` });
		await expect(pay.getByLabel("Pago em", { exact: true })).toHaveValue(TODAY);
		await pay.getByLabel("Valor pago", { exact: true }).fill("105,00");
		await pay.getByRole("button", { name: "Registrar pagamento" }).click();
		await expect(row).toContainText("Paga");
		await expect(row).toContainText(brl(10500));

		await row.getByRole("button", { name: `Editar ${name}` }).click();
		await page.getByRole("button", { name: "Desfazer pagamento…" }).click();
		const undo = page.getByRole("dialog", {
			name: `Desfazer o pagamento de “${name}”?`,
		});
		await expect(undo).toContainText(
			"O valor continua R$ 105,00; para mudar, edite a despesa.",
		);
		const confirmUndo = undo.getByRole("button", {
			name: "Desfazer pagamento",
			exact: true,
		});
		await expectDanger(confirmUndo, false);
		await confirmUndo.click();
		await expect(row).toContainText("Vencida");

		await row.getByRole("button", { name: `Editar ${name}` }).click();
		await page.getByRole("button", { name: "Excluir…" }).click();
		const question = page.getByRole("dialog", {
			name: `Excluir “${name}” de 12/03/2027?`,
		});
		await expect(question).toContainText("R$ 105,00.");
		const remove = question.getByRole("button", { name: "Excluir", exact: true });
		await expectDanger(remove);
		await remove.click();
		await expect(row).toHaveCount(0);
	});

	test("a recurring expense: change this and the following months, then end it", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Faxina");
		await openExpenses(page, WORKSHOP);
		await page.getByRole("button", { name: "Nova despesa" }).click();
		const dialog = page.getByRole("dialog", { name: "Nova despesa" });
		await dialog.getByLabel("Descrição", { exact: true }).fill(name);
		await dialog
			.getByLabel("Categoria", { exact: true })
			.selectOption("Limpeza e manutenção");
		await dialog.getByLabel("Valor", { exact: true }).fill("200,00");
		await dialog.getByLabel("Vencimento", { exact: true }).fill("2027-03-20");
		await dialog.getByLabel("Repete todo mês").check();
		await dialog.getByLabel("A primeira já está paga").check();
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		const row = recordRows(page).filter({ hasText: name });
		await expect(row).toContainText("Paga");

		await openExpenses(page, WORKSHOP, "?month=2027-04");
		await expect(row).toContainText("A pagar");
		await row.getByRole("button", { name: `Editar ${name}` }).click();
		const edit = page.getByRole("dialog", { name: "Editar despesa" });
		await edit.getByLabel("Abril de 2027 e os meses seguintes ainda não pagos").check();
		await edit.getByLabel("Valor", { exact: true }).fill("250,00");
		await edit.getByLabel("Vencimento", { exact: true }).fill("2027-04-25");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(row).toContainText(brl(25000));
		await expect(row).toContainText("25/04/2027");

		await openExpenses(page, WORKSHOP, "?month=2027-05");
		await expect(row).toContainText(brl(25000));
		await expect(row).toContainText("25/05/2027");
		await openExpenses(page, WORKSHOP, "?month=2027-03");
		await expect(row).toContainText(brl(20000));

		await openExpenses(page, WORKSHOP, "?month=2027-05");
		await row.getByRole("button", { name: `Editar ${name}` }).click();
		await page.getByRole("button", { name: "Encerrar recorrência…" }).click();
		const end = page.getByRole("dialog", { name: `Encerrar “${name}”` });
		await pickMonth(end, "Deixa de acontecer a partir de", "2027-06");
		// June 2027 to December 2028.
		await expect(end).toContainText("19 despesas a pagar serão excluídas.");
		const confirmEnd = end.getByRole("button", { name: "Encerrar", exact: true });
		await expectDanger(confirmEnd);
		await confirmEnd.click();
		await expect(end).toHaveCount(0);
		await expect(row).toContainText(brl(25000));
		await openExpenses(page, WORKSHOP, "?month=2027-06");
		await expect(row).toHaveCount(0);
	});

	test("a new expense of zero is refused under the field; one recorded before is still edited", async ({
		page,
	}, testInfo) => {
		await openExpenses(page, WORKSHOP);
		await page.getByRole("button", { name: "Nova despesa" }).click();
		const dialog = page.getByRole("dialog", { name: "Nova despesa" });
		await dialog.getByLabel("Descrição", { exact: true }).fill("Conta de Nada");
		await dialog
			.getByLabel("Categoria", { exact: true })
			.selectOption("Limpeza e manutenção");
		const amount = dialog.getByLabel("Valor", { exact: true });
		await amount.fill("0,00");
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expectRefused(amount, "O valor da despesa deve ser maior que zero.");
		await dialog.getByRole("button", { name: "Cancelar" }).click();

		const name = ZERO_EXPENSES[testInfo.repeatEachIndex % ZERO_EXPENSES.length] ?? "";
		await openExpenses(page, WORKSHOP, `?month=${ZERO_EXPENSES_MONTH}`);
		const row = recordRows(page).filter({ hasText: name });
		await row.getByRole("button", { name: `Editar ${name}` }).click();
		const edit = page.getByRole("dialog", { name: "Editar despesa" });
		await expect(edit.getByLabel("Valor", { exact: true })).toHaveValue("0,00");
		await edit
			.getByLabel("Vencimento", { exact: true })
			.fill(`${ZERO_EXPENSES_MONTH}-20`);
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(edit).toBeHidden();
		await expect(row).toContainText("20/08/2026");
		await expect(row).toContainText(brl(0));
	});

	test("“este e os seguintes” with zero is refused under the field", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Alarme");
		await openExpenses(page, WORKSHOP);
		await registerExpense(page, name, {
			amount: "90,00",
			due: "2027-03-20",
			repeats: true,
		});
		const row = recordRows(page).filter({ hasText: name });
		await row.getByRole("button", { name: `Editar ${name}` }).click();
		const edit = page.getByRole("dialog", { name: "Editar despesa" });
		await edit.getByLabel(/e os meses seguintes ainda não pagos$/).check();
		const amount = edit.getByLabel("Valor", { exact: true });
		await amount.fill("0,00");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expectRefused(
			amount,
			"O valor de uma despesa que se repete deve ser maior que zero. Para zerar um mês, altere só ele.",
		);
	});

	test("the last month of a new one offers the years around today, and back to the due date", async ({
		page,
	}) => {
		await openExpenses(page, WORKSHOP);
		await page.getByRole("button", { name: "Nova despesa" }).click();
		const dialog = page.getByRole("dialog", { name: "Nova despesa" });
		await dialog.getByLabel("Repete todo mês").check();
		const years = monthField(dialog, "Último mês").getByRole("combobox", {
			name: "Ano",
		});
		const offered = async () => {
			const texts = await years.getByRole("option").allTextContents();
			return texts.filter((text) => /^\d{4}$/.test(text));
		};
		expect([(await offered())[0], (await offered()).at(-1)]).toEqual(["2026", "2037"]);
		await dialog.getByLabel("Vencimento", { exact: true }).fill("2024-06-10");
		expect((await offered())[0]).toBe("2024");
		// Half-way through typing a year, the list stays.
		await dialog.getByLabel("Vencimento", { exact: true }).fill("0202-06-10");
		expect((await offered())[0]).toBe("2026");
	});

	test("ending says how many go, how many are late or changed, and never deletes others", async ({
		page,
		context,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Dedetização");
		await openExpenses(page, WORKSHOP, "?month=2027-02");
		await registerExpense(page, name, {
			amount: "80,00",
			due: "2027-01-10",
			repeats: true,
		});
		const row = recordRows(page).filter({ hasText: name });
		await expect(row).toContainText("10/02/2027");
		await row.getByRole("button", { name: `Editar ${name}` }).click();
		await page.getByRole("button", { name: "Encerrar recorrência…" }).click();
		const end = page.getByRole("dialog", { name: `Encerrar “${name}”` });
		const told = end.getByRole("status");
		// February 2027 to December 2028; February and March are late.
		await expect(told).toHaveText("23 despesas a pagar serão excluídas.2 já venceram.");
		await pickMonth(end, "Deixa de acontecer a partir de", "2028-12");
		await expect(told).toHaveText("1 despesa a pagar será excluída.");
		await pickMonth(end, "Deixa de acontecer a partir de", "2027-04");
		await expect(told).toHaveText("21 despesas a pagar serão excluídas.");

		// Meanwhile April gets another amount somewhere else.
		const other = await context.newPage();
		await openExpenses(other, WORKSHOP, "?month=2027-04");
		await other.getByRole("button", { name: `Editar ${name}` }).click();
		const edit = other.getByRole("dialog", { name: "Editar despesa" });
		await edit.getByLabel("Valor", { exact: true }).fill("95,00");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(edit).toBeHidden();

		const confirm = end.getByRole("button", { name: "Encerrar", exact: true });
		await confirm.click();
		await expect(end.getByRole("alert")).toContainText("Nada foi excluído");
		await expect(told).toHaveText(
			"21 despesas a pagar serão excluídas.1 está diferente da recorrência atual.",
		);
		await other.reload();
		await expect(recordRows(other).filter({ hasText: name })).toHaveCount(1);
		await confirm.click();
		await expect(end).toBeHidden();
		await expect(
			page.getByText("Recorrência encerrada; 21 despesas a pagar excluídas."),
		).toBeVisible();
		await other.reload();
		await expect(recordRows(other).filter({ hasText: name })).toHaveCount(0);
	});

	test("ending: Esc after choosing a month just closes, and a count that failed is asked for again", async ({
		page,
		expectProblem,
	}, testInfo) => {
		expectProblem(/request failed: GET/);
		const name = uniqueName(testInfo, "Jardinagem");
		await openExpenses(page, WORKSHOP);
		await registerExpense(page, name, {
			amount: "80,00",
			due: "2027-03-20",
			repeats: true,
		});
		const row = recordRows(page).filter({ hasText: name });
		const end = page.getByRole("dialog", { name: `Encerrar “${name}”` });
		const openEnd = async () => {
			await row.getByRole("button", { name: `Editar ${name}` }).click();
			await page.getByRole("button", { name: "Encerrar recorrência…" }).click();
		};
		await openEnd();
		await pickMonth(end, "Deixa de acontecer a partir de", "2027-06");
		await expect(end).toContainText("19 despesas a pagar serão excluídas.");
		await page.keyboard.press("Escape");
		await expect(end).toBeHidden();

		await page.route("**/_serverFn/**", (route) => route.abort("failed"));
		await openEnd();
		await expect(end).toContainText("Não foi possível conferir o que será excluído.");
		const again = end.getByRole("button", { name: "Conferir de novo" });
		await expectDanger(again, false);
		await page.unroute("**/_serverFn/**");
		// A double tap counts again, and does not reach "Encerrar".
		await again.dblclick();
		await expect(end).toContainText("21 despesas a pagar serão excluídas.");
		await expect(
			end.getByRole("button", { name: "Encerrar", exact: true }),
		).toBeEnabled();
	});

	test("undoing a payment seen in the cash flow says when the expense is due", async ({
		page,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Pintura");
		await openExpenses(page, WORKSHOP, "?month=2027-02");
		await registerExpense(page, name, { amount: "70,00", due: "2027-02-12" });
		const row = recordRows(page).filter({ hasText: name });
		await row.getByRole("button", { name: `Pagar ${name}` }).click();
		await page.getByRole("button", { name: "Registrar pagamento" }).click();
		await expect(row).toContainText("Paga");
		await openExpenses(page, WORKSHOP, "?month=2027-03&basis=cash");
		await row.getByRole("button", { name: `Editar ${name}` }).click();
		await page.getByRole("button", { name: "Desfazer pagamento…" }).click();
		await page.getByRole("button", { name: "Desfazer pagamento", exact: true }).click();
		await expect(notices(page)).toContainText(
			"Pagamento desfeito; a despesa vence em fevereiro de 2027.",
		);
	});

	test("an expense of another month says which, and its notice stays off dialogs and the bar @phone", async ({
		page,
		isPhone,
	}, testInfo) => {
		const name = uniqueName(testInfo, "Extintor");
		await openExpenses(page, WORKSHOP);
		await registerExpense(page, name, { amount: "60,00", due: "2027-04-10" });
		const said = "Despesa cadastrada, com vencimento em abril de 2027.";
		if (isPhone) await expectNoticeOffTheBar(page, said);
		else await expect(page.getByText(said)).toBeVisible();

		// The tall form uses the whole screen: no notice over its buttons.
		await page.getByRole("button", { name: "Nova despesa" }).click();
		const dialog = page.getByRole("dialog", { name: "Nova despesa" });
		await expect(notices(page)).toHaveCount(0);
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click({
			trial: true,
		});
		await dialog.getByRole("button", { name: "Cancelar" }).click();
		await expect(dialog).toBeHidden();

		// What can still be used is back.
		await notices(page).getByRole("button", { name: "Ver o mês" }).click();
		await expect(page).toHaveURL(/month=2027-04/);
		await expect(recordRows(page).filter({ hasText: name })).toHaveCount(1);
	});
});
