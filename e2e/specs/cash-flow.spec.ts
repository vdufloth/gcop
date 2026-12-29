import type { Locator, Page } from "@playwright/test";
import { type CashFlowModel, cashFlow, openCharges } from "../model/calculator.ts";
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
	expectMonth,
	figureOf,
	loosely,
	openScreen,
	pickMonth,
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
	if (flow.receivable.some((cents) => cents !== 0)) {
		rows.push(row("A receber (não entra no saldo)", flow.receivable, false));
	}
	if (flow.unpaid.some((cents) => cents !== 0)) {
		rows.push(row("Ainda a pagar (não entra no saldo)", flow.unpaid));
	}
	rows.push(row("Imposto das notas do mês anterior (referência)", flow.tax));
	return rows;
}

/** Whether the text is drawn in the theme's colour of what is late, read from it. */
function isOverdueRed(text: Locator): Promise<boolean> {
	return text.evaluate((node) => {
		const probe = document.createElement("span");
		probe.style.color = "var(--urgency-overdue)";
		node.append(probe);
		const red = getComputedStyle(probe).color;
		probe.remove();
		return getComputedStyle(node).color === red;
	});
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
		const { headers, rows } = await readTable(table);
		expect(rows).toEqual(closedRows(flow));
		// Nine of the twelve months it adds are still ahead.
		expect(headers.at(-1)).toMatch(/^Total\s*com previsão$/);
	});

	test("a paid transfer counts in the month of its payment; the others stay in theirs", async ({
		page,
	}) => {
		const flow = cashFlow(CURRENT_YEAR);
		// Guards the dataset: December's in January, January's in February, and a
		// February both paid short and not paid at all.
		expect(flow.paidTransfers.slice(0, 3)).toEqual([500, 19_004, 8469 + 9500]);
		expect(flow.commission[1]).toBeGreaterThan(0);
		expect(flow.unpaid[MARCH]).toBeGreaterThanOrEqual(4000);
		await openCashFlow(page, "?view=all");
		const table = page.getByRole("table");
		const { rows } = await readTable(table);
		expect(rows).toContainEqual(
			row("Pagos no mês, pela data do pagamento", flow.paidTransfers),
		);
		expect(rows).toContainEqual(
			row("Comissões sem pagamento registrado", flow.commission),
		);
		// February has a partner's material not paid; March's is of no partner.
		expect(flow.material[1]).toBeGreaterThan(0);
		expect(flow.unassigned[MARCH]).toBeGreaterThan(0);
		expect(rows).toContainEqual(
			row("Material sem pagamento registrado", flow.material),
		);
		expect(rows).toContainEqual(row("Material sem parceiro", flow.unassigned));
		await expect(table).toHaveAccessibleDescription(
			/pagamento registrado conta no mês do pagamento; sem registro, conta como saída.*mesmo que ainda não tenha sido pago.*O que falta de um repasse pago a menos/,
		);
	});

	test("what December lacks is told in its year and is still to pay in the next @phone", async ({
		page,
		isPhone,
	}) => {
		const { missingNextYear } = cashFlow(2026);
		expect(missingNextYear).toBe(200);
		expect(cashFlow(CURRENT_YEAR).unpaid[0]).toBeGreaterThanOrEqual(200);
		await openCashFlow(page, isPhone ? "?month=2026-12" : "?year=2026");
		const note = page
			.getByText(/De repasses de dezembro pagos a menos/)
			.filter({ visible: true });
		await expect(note).toContainText(
			`falta pagar ${brl(missingNextYear).replace(" ", "\u00a0")}: vence em janeiro e aparece em “Ainda a pagar” de janeiro de 2027.`,
		);
		await openCashFlow(page, `?year=${CURRENT_YEAR}`);
		await expect(note).toHaveCount(0);
	});

	test("open charges are a reference: what is late counts now, and no total has them", async ({
		page,
	}) => {
		const flow = cashFlow(CURRENT_YEAR);
		// Guards the dataset: something late, something ahead, nothing in the past.
		expect(flow.receivable[MARCH]).toBeGreaterThan(0);
		expect(flow.receivable[MARCH + 1]).toBeGreaterThan(0);
		expect(flow.receivable.slice(0, MARCH)).toEqual([0, 0]);
		const { charges, total } = openCharges();
		expect(charges.some(({ date }) => date < "2027-03")).toBe(true);
		expect(flow.receivable.reduce((all, cents) => all + cents, 0)).toBe(total);
		await openCashFlow(page);
		const table = page.getByRole("table");
		await expect(table).toHaveAccessibleDescription(
			/“A receber”.*não entram no saldo, no acumulado nem no total/,
		);
		// A year gone by has nothing left to come in, and its total is all done.
		await openCashFlow(page, "?year=2026");
		await expect(table).toHaveAccessibleName(/2026/);
		const past = await readTable(table);
		expect(past.rows).toEqual(closedRows(cashFlow(2026)));
		expect(past.headers.at(-1)).toBe("Total");
		await expect(page.getByText("A receber", { exact: false })).toHaveCount(0);
	});

	test("a forecast loss is not in red", async ({ page }) => {
		const { balance } = cashFlow(CURRENT_YEAR);
		const december = balance[11] ?? 0;
		expect(december).toBeLessThan(0);
		await openCashFlow(page);
		const cell = page
			.getByRole("row", { name: /^Saldo do mês/ })
			.getByRole("cell")
			.nth(11);
		await expect(cell).toHaveText(plain(december));
		expect(await isOverdueRed(cell.getByText(plain(december), { exact: true }))).toBe(
			false,
		);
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
		const isRed = (month: number) =>
			isOverdueRed(
				cellsOfBalance
					.nth(month)
					.getByText(plain(balance[month] ?? 0), { exact: true }),
			);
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
		// One choice of month and year, and no other.
		await expectMonth(page, "Ir para o mês", CURRENT_MONTH);
		await expect(page.getByRole("combobox")).toHaveCount(2);
		await expect(
			page.getByRole("button", { name: /^(Ano anterior|Próximo ano)$/ }),
		).toHaveCount(0);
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

	test("the month and year chosen change the whole screen, across years @phone-only", async ({
		page,
	}) => {
		await openCashFlow(page, "?month=2027-01");
		await page.getByRole("button", { name: "Mês anterior" }).click();
		await expect(page).toHaveURL(/month=2026-12/);
		await expectMonth(page, "Ir para o mês", "2026-12");
		await expect(figureOf(page, "Acumulado no ano")).toHaveText(
			brl(cashFlow(2026).cumulative[11] ?? 0),
		);
		await pickMonth(page, "Ir para o mês", "2027-02");
		await expect(figureOf(page, "Acumulado no ano")).toHaveText(
			brl(cashFlow(2027).cumulative[1] ?? 0),
		);
	});

	test("the lines: a dash for nothing, charges apart, a whole line to tap @phone-only", async ({
		page,
	}) => {
		const flow = cashFlow(CURRENT_YEAR);
		await openCashFlow(page, "?month=2027-02&view=all");
		const lines = page.getByRole("list", {
			name: "Fluxo de caixa de Fevereiro",
		});
		const receivable = lines.getByRole("listitem").filter({ hasText: "A receber" });
		await expect(receivable).toHaveText("A receber (não entra no saldo)—");
		await expect(
			page.getByText(
				/^“A receber” são as cobranças em aberto de atendimentos e de outras receitas/,
			),
		).toBeVisible();

		const category = "Aluguel e condomínio";
		const group = EXPENSE_CATEGORIES[category]?.group ?? "";
		const amount = brl(flow.groups[group]?.categories[category]?.[1] ?? 0);
		const link = lines.getByRole("link", {
			name: new RegExp(`^${category}\\s*${loosely(amount)}\\s*Ver as despesas$`),
		});
		const [line, box] = [
			await lines.getByRole("listitem").filter({ hasText: category }).boundingBox(),
			await link.boundingBox(),
		];
		expect(box?.width).toBeGreaterThan((line?.width ?? 0) - 4);
		expect(box?.height).toBeGreaterThanOrEqual(44);
		// By the name, far from the amount.
		await link.click({ position: { x: 20, y: 20 } });
		await expect(
			page.getByRole("heading", { name: "Despesas", level: 1 }),
		).toBeVisible();

		await openCashFlow(page, `?month=${CURRENT_MONTH}`);
		const now = page.getByRole("listitem").filter({ hasText: "A receber" });
		await expect(now).toContainText(brl(flow.receivable[MARCH] ?? 0));
	});

	test("a negative balance is in red, but not a forecast one @phone-only", async ({
		page,
	}) => {
		const { balance } = cashFlow(CURRENT_YEAR);
		const lost = balance.findIndex((cents) => cents < 0);
		expect(lost).toBeLessThanOrEqual(MARCH);
		await openCashFlow(page, `?month=2027-0${lost + 1}`);
		await expect(figureOf(page, "Saldo do mês")).toHaveText(brl(balance[lost] ?? 0));
		expect(await isOverdueRed(figureOf(page, "Saldo do mês"))).toBe(true);
		await openCashFlow(page, "?month=2027-12");
		await expect(figureOf(page, "Saldo do mês")).toHaveText(brl(balance[11] ?? 0));
		expect(await isOverdueRed(figureOf(page, "Saldo do mês"))).toBe(false);
	});
});
