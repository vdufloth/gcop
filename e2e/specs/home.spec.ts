import {
	expectedRevenues,
	monthSummary,
	pendingInvoices,
} from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, PAYER } from "../model/dataset.ts";
import { brDate, brl } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import { figureOf, openScreen } from "../support/screen.ts";

test("the home cards show the current month's figures @phone", async ({ page }) => {
	const expected = monthSummary(CURRENT_MONTH);
	await openScreen(page, `/${CLINIC.slug}`, "Resumo de março de 2027");
	await expect(figureOf(page, "Faturamento")).toHaveText(brl(expected.revenue));
	await expect(figureOf(page, "Recebido")).toHaveText(brl(expected.received));
	await expect(figureOf(page, "Em aberto")).toHaveText(brl(expected.open));
	await expect(figureOf(page, "Lucro líquido")).toHaveText(brl(expected.netProfit));
});

test("the home lists what payers still have to pay, late first @phone", async ({
	page,
}) => {
	await openScreen(page, `/${CLINIC.slug}`, "Resumo de março de 2027");
	const rows = page
		.getByRole("heading", { name: "Outras receitas a receber" })
		.locator("xpath=following-sibling::ul[1]")
		.getByRole("listitem");
	const expected = expectedRevenues();
	await expect(rows).toHaveCount(expected.length);
	for (const [index, revenue] of expected.entries()) {
		const row = rows.nth(index);
		await expect(row).toContainText(PAYER);
		await expect(row).toContainText(revenue.description);
		await expect(row).toContainText(brl(revenue.amount));
		const when = brDate(revenue.expected ?? "");
		await expect(row).toContainText(
			revenue.overdue ? `Atrasado, previsto para ${when}` : `Previsto para ${when}`,
		);
	}
});

test("the home lists the invoices still to issue and leads to all of them @phone", async ({
	page,
}) => {
	await openScreen(page, `/${CLINIC.slug}`, "Resumo de março de 2027");
	const rows = page
		.getByRole("heading", { name: "Notas a emitir" })
		.locator("xpath=following-sibling::ul[1]")
		.getByRole("listitem");
	const expected = pendingInvoices();
	await expect(rows).toHaveCount(expected.length);
	for (const [index, { missing }] of expected.entries()) {
		await expect(rows.nth(index)).toContainText(brl(missing));
	}
	await page
		.getByRole("link", { name: `Ver as ${expected.length} notas a emitir` })
		.click();
	await expect(page.getByRole("heading", { name: "Notas fiscais" })).toBeVisible();
});
