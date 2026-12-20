import type { Page } from "@playwright/test";
import {
	fixedCostCell,
	fixedCostInYear,
	fixedCostLines,
	fixedCostsOf,
	monthsOf,
} from "../model/calculator.ts";
import {
	CLINIC,
	CURRENT_MONTH,
	CURRENT_YEAR,
	FIXED_COSTS,
	type ModelFixedCost,
} from "../model/dataset.ts";
import { brl, monthName, plain } from "../model/money.ts";
import {
	cellLabel,
	costRow,
	expectRowCells,
	itemDetail,
	monthCell,
	openFixedCosts,
} from "../support/fixed-costs-screen.ts";
import { expect, test } from "../support/fixtures.ts";
import { figureOf } from "../support/screen.ts";

/*
 * The fixed costs of "exemplo" as seeded, against the calculator: the year
 * grid on the wide screen and the month-at-a-time list on the phone. Nothing
 * here writes.
 */

/** The screen's order: by category, then description; items without category last. */
const SCREEN_ORDER = [
	"rent",
	"course",
	"internetBefore",
	"internetAfter",
	"insurance",
	"accountant",
];

function costsShownIn(year: number, shown: boolean): ModelFixedCost[] {
	return SCREEN_ORDER.map((key) => FIXED_COSTS.find((cost) => cost.key === key))
		.filter((cost): cost is ModelFixedCost => cost !== undefined)
		.filter((cost) => fixedCostInYear(cost, year) === shown);
}

function yearTotal(year: number): number {
	return monthsOf(year).reduce((sum, month) => sum + fixedCostsOf(month), 0);
}

async function expectGridOf(page: Page, year: number): Promise<void> {
	const months = monthsOf(year);
	const rows = costsShownIn(year, true);
	await expect(page.getByRole("rowheader")).toHaveText([
		...rows.map((cost) => new RegExp(`^${cost.description}`)),
		"Total do mês",
	]);
	for (const cost of rows) {
		const cells = months.map((month) => fixedCostCell(cost, month));
		await expectRowCells(costRow(page, cost.description, itemDetail(cost)), cells);
	}
	await expect(costRow(page, "Total do mês").getByRole("cell")).toHaveText([
		...months.map((month) => plain(fixedCostsOf(month))),
		plain(yearTotal(year)),
	]);
}

test.describe("year grid (wide screen)", () => {
	test("every cell, item total and month total of 2027 match the calculator", async ({
		page,
	}) => {
		await openFixedCosts(page, CLINIC.slug);
		await expect(page.getByRole("columnheader")).toHaveText([
			"Item",
			...[
				"Jan",
				"Fev",
				"Mar",
				"Abr",
				"Mai",
				"Jun",
				"Jul",
				"Ago",
				"Set",
				"Out",
				"Nov",
				"Dez",
			],
			"Total",
		]);
		await expectGridOf(page, CURRENT_YEAR);
	});

	test("an item whose standard amount changed is two neighbouring rows", async ({
		page,
	}) => {
		await openFixedCosts(page, CLINIC.slug);
		const before = "Serviços · jan/26 a fev/27 · padrão R$ 100,00";
		const after = "Serviços · desde mar/27 · padrão R$ 120,00";
		// The screen writes "R$" with a no-break space; compare with plain spaces.
		const raw = await page.getByRole("rowheader").allTextContents();
		const headers = raw.map((text) => text.replace(/\u00a0/g, " "));
		const first = headers.indexOf(`Internet${before}`);
		expect(first).toBeGreaterThanOrEqual(0);
		expect(headers[first + 1]).toBe(`Internet${after}`);
	});

	test("each cell says whether its amount is the standard one, a typed one or none", async ({
		page,
	}) => {
		await openFixedCosts(page, CLINIC.slug);
		for (const cost of costsShownIn(CURRENT_YEAR, true)) {
			const row = costRow(page, cost.description, itemDetail(cost));
			for (const month of ["2027-01", "2027-02", "2027-03"]) {
				const label = cellLabel(fixedCostCell(cost, month));
				await expect(monthCell(row, month)).toHaveAccessibleName(
					`${cost.description}, ${monthName(month)}: ${label}. Alterar`,
				);
			}
		}
		// A short name; the legend under the table is its description.
		await expect(page.getByRole("table")).toHaveAccessibleName(
			/^Custos fixos de \d{4}$/,
		);
		await expect(page.getByRole("table")).toHaveAccessibleDescription(
			/^Valores em R\$\. Normal: valor padrão\. Sublinhado: valor digitado para o mês\. —: não conta\./,
		);
	});

	test("items that count in no month of the year are listed apart", async ({
		page,
	}) => {
		await openFixedCosts(page, CLINIC.slug);
		const apart = page.getByRole("region", { name: "Sem valor em 2027" });
		await expect(apart.getByRole("listitem")).toHaveText([
			"Curso Exemplo (Serviços · jun/26 a ago/26 · padrão R$ 300,00)",
		]);
		// Its period does not reach 2027: there is no month to type an amount for.
		await expect(apart.getByRole("button", { name: /Digitar valor/ })).toHaveCount(0);
	});

	test("the year picker shows 2026 with its own totals and comes back", async ({
		page,
	}) => {
		await openFixedCosts(page, CLINIC.slug);
		await page.getByRole("button", { name: "Ano anterior" }).click();
		await expect(costRow(page, "Curso Exemplo")).toBeVisible();
		await expectGridOf(page, 2026);
		const apart = page.getByRole("region", { name: "Sem valor em 2026" });
		await expect(apart.getByRole("listitem")).toContainText([
			"Internet (Serviços · desde mar/27 · padrão R$ 120,00)",
			"Contadora (desde jan/26 · sem valor padrão)",
		]);
		// "Contadora" is inside its period in 2026: only the amount is missing.
		const accountant = apart.getByRole("listitem").filter({ hasText: "Contadora" });
		await expect(
			accountant.getByRole("button", { name: "Digitar valor de janeiro" }),
		).toBeVisible();
		await page.getByRole("button", { name: "Ano atual" }).click();
		await expect(costRow(page, "Internet", "desde mar/27")).toBeVisible();
		await expectGridOf(page, CURRENT_YEAR);
	});

	test("a month in the address opens that month's year", async ({ page }) => {
		await openFixedCosts(page, CLINIC.slug, "?month=2026-08&year=2027");
		await expect(costRow(page, "Curso Exemplo")).toBeVisible();
		await expectGridOf(page, 2026);
	});
});

async function expectMonthList(page: Page, month: string): Promise<void> {
	const lines = fixedCostLines(month);
	const items = page.getByRole("list").first().getByRole("listitem");
	await expect(items).toHaveCount(lines.length);
	for (const line of lines) {
		const origin = line.source === "override" ? "valor do mês" : "padrão";
		const item = items.filter({ hasText: `${brl(line.amount)}${origin}` });
		await expect(item.filter({ hasText: line.description })).toHaveCount(1);
	}
}

function restingIn(month: string): number {
	const year = Number(month.slice(0, 4));
	return costsShownIn(year, true).length - fixedCostLines(month).length;
}

test.describe("one month at a time (phone)", () => {
	test("the current month lists what counts, with the month and year totals @phone-only", async ({
		page,
	}) => {
		await openFixedCosts(page, CLINIC.slug);
		await expect(page.getByLabel("Mês", { exact: true })).toHaveValue(CURRENT_MONTH);
		await expect(figureOf(page, "Custos de março")).toHaveText(
			brl(fixedCostsOf(CURRENT_MONTH)),
		);
		await expect(figureOf(page, "Total de 2027")).toHaveText(brl(yearTotal(2027)));
		await expectMonthList(page, CURRENT_MONTH);
		const resting = page.getByRole("group").filter({ hasText: "Não contam em março" });
		await expect(resting).toContainText(
			`Não contam em março (${restingIn(CURRENT_MONTH)})`,
		);
		await resting.getByText("Não contam em março").click();
		await expect(resting.getByRole("listitem")).toHaveText([
			/^Internet.*jan\/26 a fev\/27.*não conta$/,
			/^Seguro.*jan\/26 a jan\/27.*não conta$/,
		]);
		await expect(page.getByRole("table")).toBeHidden();
	});

	test("the month in the address is the month shown @phone-only", async ({ page }) => {
		await openFixedCosts(page, CLINIC.slug, "?month=2027-02");
		await expect(figureOf(page, "Custos de fevereiro")).toHaveText(
			brl(fixedCostsOf("2027-02")),
		);
		await expectMonthList(page, "2027-02");
		const rent = page.getByRole("listitem").filter({ hasText: "Aluguel Exemplo" });
		await expect(rent).toContainText(`${brl(265000)}valor do mês`);
	});

	test("the month arrows cross into the neighbouring years @phone-only", async ({
		page,
	}) => {
		await openFixedCosts(page, CLINIC.slug);
		await page.getByLabel("Mês", { exact: true }).selectOption({ label: "Dezembro" });
		await expect(figureOf(page, "Custos de dezembro")).toHaveText(
			brl(fixedCostsOf("2027-12")),
		);
		await page.getByRole("button", { name: "Próximo mês" }).click();
		await expect(figureOf(page, "Total de 2028")).toHaveText(brl(yearTotal(2028)));
		await expect(figureOf(page, "Custos de janeiro")).toHaveText(
			brl(fixedCostsOf("2028-01")),
		);
		await page.getByRole("button", { name: "Mês anterior" }).click();
		await expect(figureOf(page, "Total de 2027")).toBeVisible();
		await page.getByLabel("Mês", { exact: true }).selectOption({ label: "Janeiro" });
		await expect(figureOf(page, "Custos de janeiro")).toHaveText(
			brl(fixedCostsOf("2027-01")),
		);
		await page.getByRole("button", { name: "Mês anterior" }).click();
		await expect(figureOf(page, "Custos de dezembro")).toHaveText(
			brl(fixedCostsOf("2026-12")),
		);
		await expect(figureOf(page, "Total de 2026")).toHaveText(brl(yearTotal(2026)));
		await expectMonthList(page, "2026-12");
	});
});
