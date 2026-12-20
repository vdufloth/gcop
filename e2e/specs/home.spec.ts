import { monthSummary } from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH } from "../model/dataset.ts";
import { brl } from "../model/money.ts";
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
