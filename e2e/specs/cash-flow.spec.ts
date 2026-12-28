import type { Page } from "@playwright/test";
import { type CashFlowModel, cashFlow } from "../model/calculator.ts";
import {
	CLINIC,
	CURRENT_MONTH,
	CURRENT_YEAR,
	EXPENSE_CATEGORIES,
	EXPENSE_GROUP_ORDER,
} from "../model/dataset.ts";
import { brl, monthName, plain } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	clinicPath,
	expectInsidePanel,
	figureOf,
	openScreen,
	readTable,
	recordRows,
} from "../support/screen.ts";

/*
 * Fluxo de caixa: the year's grid and the phone's month against the
 * calculator, the two views and the way to the expenses. Read-only on "exemplo".
 */

const PATH = clinicPath(CLINIC.slug, "/fluxo-de-caixa");
const MARCH = 2;

function cells(values: number[]): string[] {
	return values.map((cents) => (cents === 0 ? "—" : plain(cents)));
}

function row(label: string, values: number[], total = true): string[] {
	const sum = values.reduce((all, cents) => all + cents, 0);
	return [label, ...cells(values), total ? (sum === 0 ? "—" : plain(sum)) : ""];
}

/** The groups the grid shows (those with movement), in the chart's order. */
function groupsInOrder(flow: CashFlowModel): string[] {
	return EXPENSE_GROUP_ORDER.filter((group) => flow.groups[group] !== undefined);
}

/** The rows of "Por grupo" with nothing opened. */
function closedRows(flow: CashFlowModel): string[][] {
	const rows = [
		["Entradas"],
		row("Recebimentos", flow.inflows),
		["Saídas"],
		row("Repasses a parceiros", flow.transfers),
		...groupsInOrder(flow).map((group) => row(group, flow.groups[group]?.cells ?? [])),
		row("Total de saídas", flow.outflows),
		row("Saldo do mês", flow.balance),
		row("Acumulado no ano", flow.cumulative, false),
	];
	if (flow.unpaid.some((cents) => cents !== 0)) {
		rows.push(row("Ainda a pagar (não entra no saldo)", flow.unpaid));
	}
	rows.push(row("Imposto das notas do mês anterior (referência)", flow.tax));
	return rows;
}

async function openCashFlow(page: Page, query = ""): Promise<void> {
	await openScreen(page, `${PATH}${query}`, "Fluxo de caixa");
}

test.describe("the year's grid", () => {
	test("the grid sits inside the page's panel", async ({ page }) => {
		await openCashFlow(page);
		await expectInsidePanel(page);
	});

	test("by group: money in, money out, balance and the references", async ({
		page,
	}) => {
		const flow = cashFlow(CURRENT_YEAR);
		await openCashFlow(page);
		const table = page.getByRole("table", {
			name: `Fluxo de caixa de ${CURRENT_YEAR}`,
		});
		const { rows } = await readTable(table);
		expect(rows).toEqual(closedRows(flow));
	});

	test("a negative balance is in the colour of what is late, a positive one is not", async ({
		page,
	}) => {
		const { balance } = cashFlow(CURRENT_YEAR);
		const negative = balance.findIndex((cents) => cents < 0);
		const positive = balance.findIndex((cents) => cents > 0);
		expect(Math.min(negative, positive)).toBeGreaterThanOrEqual(0);
		await openCashFlow(page);
		const cellsOfBalance = page
			.getByRole("row")
			.filter({ has: page.getByRole("rowheader", { name: "Saldo do mês" }) })
			.getByRole("cell");
		/** Whether the amount is drawn in the theme's colour, read from it. */
		const isRed = (month: number) =>
			cellsOfBalance
				.nth(month)
				.getByText(plain(balance[month] ?? 0), { exact: true })
				.evaluate((node) => {
					const probe = document.createElement("span");
					probe.style.color = "var(--urgency-overdue)";
					node.append(probe);
					const red = getComputedStyle(probe).color;
					probe.remove();
					return getComputedStyle(node).color === red;
				});
		expect(await isRed(negative)).toBe(true);
		expect(await isRed(positive)).toBe(false);
	});

	test("a group opens on its own; Geral opens every one", async ({ page }) => {
		const flow = cashFlow(CURRENT_YEAR);
		const [group] = groupsInOrder(flow);
		if (!group) throw new Error("The dataset must have a group with movement.");
		const categories = flow.groups[group]?.categories ?? {};
		await openCashFlow(page);
		const table = page.getByRole("table", {
			name: `Fluxo de caixa de ${CURRENT_YEAR}`,
		});

		await table.getByRole("button", { name: group }).click();
		await expect(table.getByRole("button", { name: group })).toHaveAttribute(
			"aria-expanded",
			"true",
		);
		const opened = await readTable(table);
		for (const [category, values] of Object.entries(categories)) {
			expect(opened.rows).toContainEqual(row(category, values));
		}

		await page.getByRole("button", { name: "Geral" }).click();
		await expect(page).toHaveURL(/view=all/);
		const all = await readTable(table);
		for (const [method, values] of Object.entries(flow.byMethod)) {
			expect(all.rows).toContainEqual(row(method, values));
		}
		for (const name of groupsInOrder(flow)) {
			for (const [category, values] of Object.entries(
				flow.groups[name]?.categories ?? {},
			)) {
				expect(all.rows).toContainEqual(row(category, values));
			}
		}
	});

	test("a category's amount opens the expenses of that month and category", async ({
		page,
	}) => {
		const flow = cashFlow(CURRENT_YEAR);
		const category = "Aluguel e condomínio";
		const group = EXPENSE_CATEGORIES[category]?.group ?? "";
		const february = flow.groups[group]?.categories[category]?.[1] ?? 0;
		expect(february).toBeGreaterThan(0);
		await openCashFlow(page, "?view=all");

		await page
			.getByRole("link", {
				name: `${category}, ${monthName("2027-02")}: ${plain(february)}. Ver as despesas`,
			})
			.click();
		await expect(
			page.getByRole("heading", { name: "Despesas", level: 1 }),
		).toBeVisible();
		await expect(page.getByLabel("Filtrar por categoria")).toHaveValue(/.+/);
		await expect(recordRows(page)).toHaveCount(1);
		await expect(recordRows(page)).toContainText(brl(february));
	});

	test("an expense paid after its due month opens from the month it was paid", async ({
		page,
	}) => {
		const flow = cashFlow(CURRENT_YEAR);
		const category = "Limpeza e manutenção";
		const group = EXPENSE_CATEGORIES[category]?.group ?? "";
		const march = flow.groups[group]?.categories[category]?.[MARCH] ?? 0;
		expect(march).toBeGreaterThan(0);
		await openCashFlow(page, "?view=all");

		await page
			.getByRole("link", {
				name: `${category}, ${monthName(CURRENT_MONTH)}: ${plain(march)}. Ver as despesas`,
			})
			.click();
		await expect(
			page.getByRole("note").filter({ hasText: "Como no fluxo de caixa" }),
		).toBeVisible();
		await expect(recordRows(page)).toHaveCount(1);
		await expect(recordRows(page)).toContainText(brl(march));
	});

	test("“Gerar até” that fails says so and keeps the focus", async ({
		page,
		expectProblem,
	}) => {
		expectProblem(/request failed: POST/);
		await openCashFlow(page, "?year=2029");
		await page.route("**/_serverFn/**", (route) =>
			route.request().method() === "POST" ? route.abort("failed") : route.continue(),
		);
		const extend = page.getByRole("button", { name: /^Gerar até/ });
		await extend.click();
		await expect(
			page.getByText("Não foi possível salvar. Tente de novo."),
		).toBeVisible();
		await expect(extend).toBeFocused();
	});

	test("the old Custos fixos address opens the cash flow", async ({ page }) => {
		await page.goto(clinicPath(CLINIC.slug, "/custos-fixos?year=2026"));
		await expect(
			page.getByRole("heading", { name: "Fluxo de caixa", level: 1 }),
		).toBeVisible();
		await expect(
			page.getByRole("table", { name: "Fluxo de caixa de 2026" }),
		).toBeVisible();
	});
});

test.describe("on a phone", () => {
	test("one month at a time, with its figures @phone-only", async ({ page }) => {
		const flow = cashFlow(CURRENT_YEAR);
		await openCashFlow(page);
		await expect(page.getByRole("combobox", { name: "Mês" })).toHaveValue(
			CURRENT_MONTH,
		);
		await expect(figureOf(page, "Entradas")).toHaveText(brl(flow.inflows[MARCH] ?? 0));
		await expect(figureOf(page, "Saídas")).toHaveText(brl(flow.outflows[MARCH] ?? 0));
		await expect(figureOf(page, "Saldo do mês")).toHaveText(
			brl(flow.balance[MARCH] ?? 0),
		);
		await expect(figureOf(page, "Acumulado no ano")).toHaveText(
			brl(flow.cumulative[MARCH] ?? 0),
		);

		await page.getByRole("button", { name: "Próximo mês" }).click();
		// In the address: coming back from a link opens the same month.
		await expect(page).toHaveURL(/month=2027-04/);
		await expect(page.getByRole("note").filter({ hasText: "Previsão." })).toBeVisible();
		await expect(figureOf(page, "Saídas")).toHaveText(
			brl(flow.outflows[MARCH + 1] ?? 0),
		);
	});
});
