import { expectedRevenues, monthSummary } from "../model/calculator.ts";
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
