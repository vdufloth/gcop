import type { Page } from "@playwright/test";
import {
	allExpenses,
	type ExpenseInstance,
	expenseStatus,
	expensesDueIn,
} from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, TODAY } from "../model/dataset.ts";
import { brl } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	clinicPath,
	figureOf,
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
		await undo.getByRole("button", { name: "Desfazer pagamento", exact: true }).click();
		await expect(row).toContainText("Vencida");

		await row.getByRole("button", { name: `Editar ${name}` }).click();
		await page.getByRole("button", { name: "Excluir…" }).click();
		await page
			.getByRole("dialog", { name: `Excluir “${name}” de 12/03/2027?` })
			.getByRole("button", { name: "Excluir", exact: true })
			.click();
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
		await end.getByRole("button", { name: "Encerrar", exact: true }).click();
		await expect(end).toHaveCount(0);
		await expect(row).toContainText(brl(25000));
		await openExpenses(page, WORKSHOP, "?month=2027-06");
		await expect(row).toHaveCount(0);
	});
});
