import type { Locator, Page } from "@playwright/test";
import {
	expenseLines,
	invoicesOf,
	type MonthSummary,
	monthSummary,
	receivedByMethod,
	receivedBySource,
	type TransferKey,
	transferKeysOf,
	valueByProcedure,
	type YearTotals,
	yearStatement,
} from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, CURRENT_YEAR, PARTNERS } from "../model/dataset.ts";
import { brl, monthName, plain } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import { keepLastRows, readPdfText } from "../support/pdf-text.ts";
import { PAID_AHEAD } from "../support/recurring-data.ts";
import {
	accountMenu,
	clinicPath,
	expectInsidePanel,
	figureOf,
	lineOf,
	loosely,
	openScreen,
	readTable,
	sectionOf,
} from "../support/screen.ts";
import { LONG_MONTH } from "../support/transfer-data.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Resumo mensal: the year grid, the month detail and the figures they share with the
 * home screen, all against the independent calculator. Read-only on "exemplo".
 */

const YEAR_PATH = `/${CLINIC.slug}/resumo`;
const monthPath = (month: string) => `${YEAR_PATH}/${month}`;
/** The suite's current month, March 2027, among the twelve. */
const MARCH = 2;
const MONTH_LABELS = [
	"Janeiro",
	"Fevereiro",
	"Março",
	"Abril",
	"Maio",
	"Junho",
	"Julho",
	"Agosto",
	"Setembro",
	"Outubro",
	"Novembro",
	"Dezembro",
];

function partnerName(key: TransferKey): string | null {
	return PARTNERS.find((partner) => partner.key === key)?.name ?? null;
}

function transferLabel(key: TransferKey): string {
	return `Repasse ${partnerName(key) ?? "sem parceiro"}`;
}

/** The transfer of a partner in a month row or in the totals row. */
function transferIn(row: MonthSummary | YearTotals, key: TransferKey): number {
	const line = row.transfers[key];
	if (line === undefined) return 0;
	return typeof line === "number" ? line : line.total;
}

/**
 * The figures of a row in the order of the table's columns, as plain cents;
 * `overpaid` when the year has the "Pago a mais" column.
 */
function figuresOf(
	row: MonthSummary | YearTotals,
	keys: TransferKey[],
	overpaid: boolean,
): number[] {
	return [
		row.value,
		row.revenue,
		row.received,
		row.tax,
		row.commission,
		row.material,
		...keys.map((key) => transferIn(row, key)),
		row.profitBeforeExpenses,
		row.expenses,
		row.netProfit,
		row.open,
		...(overpaid ? [row.overpaid] : []),
	];
}

function columnLabels(keys: TransferKey[], overpaid: boolean): string[] {
	return [
		"Atendimentos",
		"Valor dos atendimentos",
		"Faturamento",
		"Recebido",
		"Imposto",
		"Comissões",
		"Material",
		...keys.map(transferLabel),
		"Lucro antes das despesas",
		"Despesas",
		"Lucro líquido",
		"Em aberto",
		...(overpaid ? ["Pago a mais"] : []),
	];
}

type Row = MonthSummary | YearTotals;

/** A line of the year grid: a label and how to read its figure from a month or the totals. */
interface GridLine {
	label: string;
	value: (row: Row) => number;
	count?: boolean;
}

/** The home screen's four figures, in the cards' order: the grid's first rows. */
const HEADLINE_LINES: GridLine[] = [
	{ label: "Faturamento", value: (row) => row.revenue },
	{ label: "Recebido", value: (row) => row.received },
	{ label: "Em aberto", value: (row) => row.open },
	{ label: "Lucro líquido", value: (row) => row.netProfit },
];

/** Every other figure of the statement, in its order, under "Detalhes". */
function detailLines(keys: TransferKey[], overpaid: boolean): GridLine[] {
	return [
		{ label: "Atendimentos", value: (row) => row.appointments, count: true },
		{ label: "Valor dos atendimentos", value: (row) => row.value },
		{ label: "Imposto", value: (row) => row.tax },
		{ label: "Comissões", value: (row) => row.commission },
		{ label: "Material", value: (row) => row.material },
		...keys.map((key) => ({
			label: transferLabel(key),
			value: (row: Row) => transferIn(row, key),
		})),
		{ label: "Lucro antes das despesas", value: (row) => row.profitBeforeExpenses },
		{ label: "Despesas", value: (row) => row.expenses },
		...(overpaid ? [{ label: "Pago a mais", value: (row: Row) => row.overpaid }] : []),
	];
}

/** A grid row as the screen writes it: counts as they are, money without "R$", zero as a dash. */
function gridRow(
	line: GridLine,
	statement: ReturnType<typeof yearStatement>,
): string[] {
	const cell = (row: Row) => {
		const value = line.value(row);
		if (line.count) return String(value);
		return value === 0 ? "—" : plain(value);
	};
	const total = statement.totals ? cell(statement.totals) : "";
	return [line.label, ...statement.months.map(cell), total];
}

function gridHeaders(
	year: number,
	statement: ReturnType<typeof yearStatement>,
	totals: string,
): string[] {
	const months = statement.months.map((month, at) =>
		month.forecast
			? `${MONTH_LABELS[at]} previsão`
			: year === CURRENT_YEAR && at === MARCH
				? `${MONTH_LABELS[at]} mês atual`
				: MONTH_LABELS[at],
	);
	return [String(year), ...months, statement.totals ? `Total ${totals}` : "Total"];
}

async function openYear(page: Page, year: number): Promise<void> {
	await page.goto(`${YEAR_PATH}?year=${year}`);
	await expect(
		page.getByRole("heading", { name: "Resumo mensal", exact: true }),
	).toBeVisible();
}

async function openMonth(page: Page, month: string): Promise<void> {
	await openScreen(page, monthPath(month), `Resumo de ${monthName(month)}`);
}

async function expectCards(scope: Page | Locator, month: MonthSummary): Promise<void> {
	await expect(figureOf(scope, "Faturamento")).toHaveText(brl(month.revenue));
	await expect(figureOf(scope, "Recebido")).toHaveText(brl(month.received));
	await expect(figureOf(scope, "Em aberto")).toHaveText(brl(month.open));
	await expect(figureOf(scope, "Lucro líquido")).toHaveText(brl(month.netProfit));
}

async function cardTexts(page: Page): Promise<string[]> {
	const labels = ["Faturamento", "Recebido", "Em aberto", "Lucro líquido"];
	return Promise.all(labels.map((label) => figureOf(page, label).innerText()));
}

test.describe("year grid", () => {
	test("2027: the home figures per month, totals only up to March", async ({
		page,
	}) => {
		const statement = yearStatement(CURRENT_YEAR);
		await openYear(page, CURRENT_YEAR);
		const table = page.getByRole("table");
		const { headers, rows } = await readTable(table);

		expect(headers).toEqual(gridHeaders(CURRENT_YEAR, statement, "2027 até março"));
		await expect(table.locator("[aria-current]")).toHaveText(/^Março/);
		expect(rows).toEqual([
			...HEADLINE_LINES.map((line) => gridRow(line, statement)),
			["Detalhes"],
		]);
	});

	test("'Detalhes' opens every other figure of the year", async ({ page }) => {
		const statement = yearStatement(CURRENT_YEAR);
		const keys = transferKeysOf(statement.months);
		await openYear(page, CURRENT_YEAR);
		const table = page.getByRole("table");
		const toggle = table.getByRole("button", { name: "Detalhes" });
		await expect(toggle).toHaveAttribute("aria-expanded", "false");
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-expanded", "true");

		const { rows } = await readTable(table);
		expect(rows.slice(HEADLINE_LINES.length + 1)).toEqual(
			detailLines(keys, statement.overpaid).map((line) => gridRow(line, statement)),
		);
	});

	test("forecast months carry appointments and expenses but stay out of the totals", () => {
		// Guards the dataset itself: without a forecast month that has figures,
		// the totals test above could not tell "up to March" from "whole year".
		const statement = yearStatement(CURRENT_YEAR);
		const april = statement.months[3];
		expect(april.forecast).toBe(true);
		expect(april.value).toBeGreaterThan(0);
		expect(april.expenses).toBeGreaterThan(0);
		const wholeYear = statement.months.reduce((total, month) => total + month.value, 0);
		expect(statement.totals?.value).toBe(wholeYear - april.value);
	});

	test("a past year adds its twelve months and has no forecast", async ({ page }) => {
		const statement = yearStatement(CURRENT_YEAR - 1);
		await openYear(page, CURRENT_YEAR - 1);
		const table = page.getByRole("table");
		const { headers, rows } = await readTable(table);

		expect(headers).toEqual(gridHeaders(CURRENT_YEAR - 1, statement, "2026"));
		expect(rows.slice(0, HEADLINE_LINES.length)).toEqual(
			HEADLINE_LINES.map((line) => gridRow(line, statement)),
		);
		await expect(table.getByText("previsão")).toHaveCount(0);
	});

	test("a year that has not started is all forecast and has no totals", async ({
		page,
	}) => {
		await openYear(page, CURRENT_YEAR + 1);
		const table = page.getByRole("table");
		await expect(table.getByText("previsão", { exact: true })).toHaveCount(12);
		await expect(table).toHaveAccessibleName(`Resumo mensal de ${CURRENT_YEAR + 1}`);
		await expect(table).toHaveAccessibleDescription(/O ano ainda não começou/);
	});

	test("the month's name opens its detail", async ({ page }) => {
		await openYear(page, CURRENT_YEAR);
		await page.getByRole("link", { name: "Fevereiro", exact: true }).click();
		await expect(
			page.getByRole("heading", { name: "Resumo de fevereiro de 2027" }),
		).toBeVisible();
	});

	test("the grid sits inside the page's panel", async ({ page }) => {
		await openYear(page, CURRENT_YEAR);
		await expectInsidePanel(page);
	});
});

test.describe("year on a phone", () => {
	test("totals as a list, realized months newest first, forecasts apart @phone-only", async ({
		page,
	}) => {
		const statement = yearStatement(CURRENT_YEAR);
		const keys = transferKeysOf(statement.months);
		if (statement.totals === null) throw new Error("2027 must have totals.");
		await openYear(page, CURRENT_YEAR);

		const totals = sectionOf(page, "Total de 2027 até março");
		const labels = columnLabels(keys, statement.overpaid).slice(1);
		const figures = figuresOf(statement.totals, keys, statement.overpaid);
		await expect(figureOf(totals, "Atendimentos")).toHaveText(
			String(statement.totals.appointments),
		);
		for (const [index, label] of labels.entries()) {
			await expect(figureOf(totals, label)).toHaveText(brl(figures[index]));
		}

		const realized = sectionOf(page, "Mês a mês").getByRole("heading", { level: 3 });
		await expect(realized).toHaveText(["Março", "Fevereiro", "Janeiro"]);
		const forecast = sectionOf(page, "Previsão").getByRole("heading", { level: 3 });
		await expect(forecast).toHaveCount(0);
		await page.getByRole("button", { name: "Ver previsão (9 meses)" }).click();
		await expect(forecast).toHaveText(MONTH_LABELS.slice(3));
	});

	test("the forecast unfolds with the keyboard, tells its state and is found open again @phone-only", async ({
		page,
	}) => {
		await openYear(page, CURRENT_YEAR);
		const section = sectionOf(page, "Previsão");
		await expect(section).toContainText("Ficam fora do total.");
		const toggle = section.getByRole("button", { name: "Ver previsão (9 meses)" });
		await expect(toggle).toHaveAttribute("aria-expanded", "false");
		await toggle.press("Enter");
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
		await expect(toggle).toBeFocused();
		const list = await toggle.getAttribute("aria-controls");
		await expect(page.locator(`[id="${list}"]`).getByRole("link")).toHaveCount(9);

		// Only the rent and the like are known of December: a line says it.
		const december = monthSummary("2027-12");
		expect(december.value).toBe(0);
		expect(december.netProfit).toBeLessThan(0);
		const card = section.getByRole("link", { name: /Dezembro/ });
		await expect(card).toContainText(`lucro previsto ${brl(december.netProfit)}`);
		await expect(figureOf(card, "Faturamento")).toHaveCount(0);
		await expectCards(
			section.getByRole("link", { name: /Abril/ }),
			monthSummary("2027-04"),
		);
		await card.click();
		await expect(
			page.getByRole("heading", { name: "Resumo de dezembro de 2027" }),
		).toBeVisible();
		await page.goBack();
		await expect(toggle).toHaveAttribute("aria-expanded", "true");
	});

	test("a year that has not started shows its months at once @phone-only", async ({
		page,
	}) => {
		await openYear(page, CURRENT_YEAR + 1);
		const section = sectionOf(page, "Previsão");
		await expect(section.getByRole("heading", { level: 3 })).toHaveText(MONTH_LABELS);
		await expect(section.getByRole("button")).toHaveCount(0);
	});

	test("an overpayment of a folded month stays in sight @phone-only", async ({
		page,
	}) => {
		await openScreen(
			page,
			clinicPath(WORKSHOPS.recurring.slug, "/resumo"),
			"Resumo mensal",
		);
		const section = sectionOf(page, "Previsão");
		const note = section.getByRole("note");
		await expect(section.getByRole("heading", { level: 3 })).toHaveCount(0);
		await expect(note).toHaveText(
			new RegExp(
				`^Maio: pago a mais ${loosely(brl(PAID_AHEAD.paid - PAID_AHEAD.amount))}`,
			),
		);
		await section.getByRole("button", { name: /^Ver previsão/ }).click();
		await expect(note).toHaveCount(0);
		await expect(section.getByRole("link", { name: /Maio/ })).toContainText(
			"pago a mais",
		);
	});

	test("a month card shows the month's headline figures and opens the detail @phone-only", async ({
		page,
	}) => {
		const february = monthSummary("2027-02");
		await openYear(page, CURRENT_YEAR);
		const card = sectionOf(page, "Mês a mês").getByRole("link", { name: /Fevereiro/ });
		await expectCards(card, february);
		await card.click();
		await expect(
			page.getByRole("heading", { name: "Resumo de fevereiro de 2027" }),
		).toBeVisible();
		await expectCards(page, february);
	});
});

test("the overpayment shows in the year: a row of the grid and a note on the month's card @phone", async ({
	page,
	isPhone,
}) => {
	const statement = yearStatement(CURRENT_YEAR);
	const january = statement.months[0];
	// Guards the dataset: without an overpaid appointment nothing here is tested.
	expect(statement.overpaid).toBe(true);
	expect(january.overpaid).toBeGreaterThan(0);
	await openYear(page, CURRENT_YEAR);
	if (isPhone) {
		const card = sectionOf(page, "Mês a mês").getByRole("link", { name: /Janeiro/ });
		await expect(card).toContainText(`pago a mais ${brl(january.overpaid)}`);
		expect(statement.months[2].overpaid).toBe(0);
		const march = sectionOf(page, "Mês a mês").getByRole("link", { name: /Março/ });
		await expect(march).not.toContainText("pago a mais");
		return;
	}
	const table = page.getByRole("table");
	await table.getByRole("button", { name: "Detalhes" }).click();
	const { rows } = await readTable(table);
	const row = rows.find((each) => each[0] === "Pago a mais") ?? [];
	expect(row[1]).toBe(plain(january.overpaid));
});

test.describe("month detail", () => {
	for (const month of ["2027-01", "2027-02", "2027-03"]) {
		test(`${month}: cards and result lines @phone`, async ({ page }) => {
			const expected = monthSummary(month);
			await openMonth(page, month);
			await expectCards(page, expected);
			await expectResult(page, expected);
		});

		test(`${month}: transfers, kinds, procedures, methods and expenses`, async ({
			page,
		}) => {
			await openMonth(page, month);
			await expectTransfers(page, monthSummary(month));
			await expectSources(page, month);
			await expectBreakdowns(page, month);
			await expectExpenses(page, month);
		});
	}

	test("the home profit, the year grid and the month detail agree to the cent", async ({
		page,
	}) => {
		await openScreen(page, `/${CLINIC.slug}`, "Início");
		const homeProfit = await figureOf(page, "Lucro líquido").innerText();
		await page.getByRole("link", { name: "Lucro líquido" }).click();
		await expect(
			page.getByRole("heading", { name: "Resumo de março de 2027" }),
		).toBeVisible();
		const detail = await cardTexts(page);
		expect(detail.at(-1)).toBe(homeProfit);

		await openYear(page, CURRENT_YEAR);
		const { headers, rows } = await readTable(page.getByRole("table"));
		const march = headers.indexOf("Março mês atual");
		const inTable = ["Faturamento", "Recebido", "Em aberto", "Lucro líquido"].map(
			(label) => {
				const cell = rows.find((row) => row[0] === label)?.[march] ?? "";
				return cell === "—" ? "R$ 0,00" : `R$ ${cell}`.replace("R$ -", "-R$ ");
			},
		);
		expect(inTable).toEqual(detail.map((text) => text.replace(/\s+/g, " ")));
	});

	test("a loss is red in the card as in its line, which says all that is taken out @phone", async ({
		page,
	}) => {
		expect(monthSummary(CURRENT_MONTH).netProfit).toBeLessThan(0);
		await openMonth(page, CURRENT_MONTH);
		const colorOf = (amount: Locator) =>
			amount.evaluate((node) => getComputedStyle(node).color);
		const loss = brl(monthSummary(CURRENT_MONTH).netProfit);
		const line = lineOf(sectionOf(page, "Resultado do mês"), "(=) Lucro líquido", loss);
		const red = await colorOf(line.getByText(loss, { exact: true }));
		expect(await colorOf(figureOf(page, "Lucro líquido"))).toBe(red);
		expect(await colorOf(figureOf(page, "Recebido"))).not.toBe(red);
		await expect(
			page.getByText("após imposto, comissões, material e despesas"),
		).toBeVisible();
	});

	test("the overpaid note shows only in the month of the overpaid appointment", async ({
		page,
	}) => {
		// January has the overpaid appointment; March has none: the note must follow the month.
		const january = monthSummary("2027-01");
		expect(january.overpaid).toBeGreaterThan(0);
		await openMonth(page, "2027-01");
		// The sheet for the paper, hidden on screen, says it too.
		const note = page
			.getByText(`pago a mais ${brl(january.overpaid)}`)
			.filter({ visible: true });
		await expect(note).toHaveCount(1);
		await openMonth(page, CURRENT_MONTH);
		await expect(page.getByText(/pago a mais/)).toHaveCount(0);
	});

	test("a month that has not come is marked as forecast", async ({ page }) => {
		const april = monthSummary("2027-04");
		await openMonth(page, "2027-04");
		await expect(page.getByRole("note")).toContainText("Previsão.");
		await expectCards(page, april);
		await expectResult(page, april);
	});
});

test.describe("month range", () => {
	for (const month of ["1999-12", "2100-01", "2027-13", "marco"]) {
		test(`"${month}" is not a month: page not found, inside the clinic`, async ({
			page,
			expectProblem,
		}) => {
			expectProblem(/HTTP 404: GET .*\/resumo\//);
			await page.goto(monthPath(month));
			await expect(
				page.getByRole("heading", { name: "Página não encontrada" }),
			).toBeVisible();
			await expect(page.getByRole("link", { name: "Voltar ao início" })).toBeVisible();
			await expect(accountMenu(page)).toBeVisible();
		});
	}

	for (const month of ["2000-01", "2099-12"]) {
		test(`${month} is the edge of the range and opens`, async ({ page }) => {
			await openMonth(page, month);
			await expect(figureOf(page, "Faturamento")).toHaveText(brl(0));
		});
	}
});

async function expectResult(page: Page, month: MonthSummary): Promise<void> {
	const result = sectionOf(page, "Resultado do mês");
	const lines: [string, number][] = [
		["Recebido", month.received],
		["(−) Imposto", month.tax],
		["(−) Comissões", month.commission],
		["(−) Material repassado", month.material],
		["(=) Lucro antes das despesas", month.profitBeforeExpenses],
		["(−) Despesas", month.expenses],
		["(=) Lucro líquido", month.netProfit],
	];
	for (const [label, cents] of lines) {
		await expect(lineOf(result, label, brl(cents))).toBeVisible();
	}
}

async function expectTransfers(page: Page, month: MonthSummary): Promise<void> {
	const transfers = sectionOf(page, "Repasse por parceiro");
	const keys = transferKeysOf([month]);
	for (const key of keys) {
		const line = month.transfers[key] ?? { commission: 0, material: 0, total: 0 };
		const label = partnerName(key) ?? "Sem parceiro";
		const row = lineOf(transfers, label, brl(line.total));
		await expect(row).toBeVisible();
		if (key === "none") continue;
		await expect(row).toContainText(
			`comissão ${brl(line.commission)} + material ${brl(line.material)}`,
		);
	}
	await expect(lineOf(transfers, "Total", brl(month.transferTotal))).toBeVisible();
	// Partner lines plus the total: nobody else is listed.
	await expect(transfers.getByRole("listitem")).toHaveCount(keys.length + 1);
}

async function expectSources(page: Page, month: string): Promise<void> {
	const { appointment, other } = receivedBySource(month);
	const section = sectionOf(page, "Recebido por origem");
	await expect(
		lineOf(section, "Atendimentos", brl(appointment.received)),
	).toBeVisible();
	await expect(lineOf(section, "Outras receitas", brl(other.received))).toBeVisible();
	const total = brl(appointment.received + other.received);
	await expect(lineOf(section, "Total", total)).toBeVisible();
	await expect(section.getByRole("listitem")).toHaveCount(3);
}

async function expectBreakdowns(page: Page, month: string): Promise<void> {
	const procedures = Object.entries(valueByProcedure(month));
	const byProcedure = sectionOf(page, "Valor dos atendimentos");
	for (const [label, line] of procedures) {
		await expect(lineOf(byProcedure, label, brl(line.billed))).toBeVisible();
	}
	const value = monthSummary(month).value;
	await expect(lineOf(byProcedure, "Total", brl(value))).toBeVisible();
	await expect(byProcedure.getByRole("listitem")).toHaveCount(procedures.length + 1);

	const invoices = invoicesOf(month);
	const invoiced = sectionOf(page, "Notas fiscais do mês");
	const total = invoices.reduce((all, invoice) => all + invoice.amount, 0);
	await expect(lineOf(invoiced, "Faturamento", brl(total))).toContainText(
		invoices.length === 1 ? "1 nota emitida" : `${invoices.length} notas emitidas`,
	);

	const methods = Object.entries(receivedByMethod(month));
	const byMethod = sectionOf(page, "Recebido por forma de pagamento");
	for (const [label, line] of methods) {
		await expect(lineOf(byMethod, label, brl(line.received))).toBeVisible();
	}
	await expect(byMethod.getByRole("listitem")).toHaveCount(methods.length);
}

async function expectExpenses(page: Page, month: string): Promise<void> {
	const lines = expenseLines(month);
	const expenses = sectionOf(page, "Despesas do mês");
	for (const line of lines) {
		const row = lineOf(expenses, line.category, brl(line.amount));
		await expect(row).toBeVisible();
		const count = line.count === 1 ? "1 despesa" : `${line.count} despesas`;
		await expect(row).toContainText(`${line.group} · ${count}`);
	}
	const total = lines.reduce((sum, line) => sum + line.amount, 0);
	await expect(lineOf(expenses, "Total", brl(total))).toBeVisible();
	await expect(expenses.getByRole("listitem")).toHaveCount(lines.length + 1);
}

/** Without spaces: where a PDF puts them is layout, not content. */
const dense = (text: string) => text.replace(/\s+/g, "");

async function printed(page: Page) {
	const pdf = readPdfText(await page.pdf({ format: "A4", preferCSSPageSize: true }));
	return { ...pdf, pages: pdf.pages.map(dense) };
}

test.describe("on paper", () => {
	test("the year lies down on one A4, with every row and forecast month whatever the screen @phone", async ({
		page,
	}) => {
		const statement = yearStatement(CURRENT_YEAR);
		const keys = transferKeysOf(statement.months);
		await openYear(page, CURRENT_YEAR);
		await expect(
			page.getByRole("button", { name: "Imprimir / salvar PDF" }),
		).toBeVisible();
		const { pages, size } = await printed(page);
		expect([size.width, size.height].map(Math.round)).toEqual([842, 595]);
		expect(pages).toHaveLength(1);
		const [paper] = pages;
		const lines = [...HEADLINE_LINES, ...detailLines(keys, statement.overpaid)];
		for (const text of [
			CLINIC.name,
			`Resumo mensal de ${CURRENT_YEAR}`,
			"Total de 2027 até março · Gerado em 15/03/2027",
			...lines.map((line) => gridRow(line, statement).join(" ")),
			"Dezembro previsão",
			"Página 1 de 1",
		]) {
			expect(paper, text).toContain(dense(text));
		}
		for (const text of ["Imprimir", "Detalhes", "Ver previsão", "Clique no mês"]) {
			expect(paper).not.toContain(dense(text));
		}
	});

	test("the month stands on one A4, with every section of the screen @phone", async ({
		page,
	}) => {
		const month = monthSummary(CURRENT_MONTH);
		await openMonth(page, CURRENT_MONTH);
		const { pages, size } = await printed(page);
		expect([size.width, size.height].map(Math.round)).toEqual([595, 842]);
		expect(pages).toHaveLength(1);
		const [paper] = pages;
		const methods = Object.entries(receivedByMethod(CURRENT_MONTH));
		for (const text of [
			CLINIC.name,
			`Resumo de ${monthName(CURRENT_MONTH)}`,
			"Gerado em 15/03/2027",
			`Faturamento ${brl(month.revenue)}`,
			`Em aberto ${brl(month.open)}`,
			`(=) Lucro antes das despesas ${brl(month.profitBeforeExpenses)}`,
			`(=) Lucro líquido ${brl(month.netProfit)}`,
			`Total comissões + material ${brl(month.transferTotal)}`,
			"Notas fiscais do mês",
			"Recebido por origem",
			"Recebido por forma de pagamento",
			...methods.map(([, line]) => brl(line.received)),
			`Total ${brl(month.value)}`,
			...expenseLines(CURRENT_MONTH).map((line) => line.category),
			`Total ${brl(month.expenses)}`,
			"Página 1 de 1",
		]) {
			expect(paper, text).toContain(dense(text));
		}
		expect(paper).not.toContain("Imprimir");
	});

	test("a month with long lists: no blank page, no title nor total left alone", async ({
		page,
	}) => {
		test.setTimeout(90_000);
		await openScreen(
			page,
			`/${WORKSHOPS.transfers.slug}/resumo/${LONG_MONTH.month}`,
			/^Resumo de outubro/,
		);
		const lists = page.locator("article.paper-sheet table");
		const keep = (title: string, rows: number) =>
			keepLastRows(lists.filter({ hasText: title }).locator("tbody"), rows);
		const full = await printed(page);
		expect(full.pages.length).toBeGreaterThan(1);
		// The left column out of the way, the expenses get one line less each time.
		await keep("Repasse por parceiro", 3);
		const counts = new Set<number>();
		for (let left = LONG_MONTH.categories.length + 1; left > 2; left -= 1) {
			await keep("Despesas do mês", left);
			const { pages } = await printed(page);
			counts.add(pages.length);
			const linesOn = pages.map((text) => text.split("1despesa").length - 1);
			expect(linesOn.reduce((sum, lines) => sum + lines, 0)).toBe(left - 1);
			pages.forEach((text, at) => {
				// The title is on every page that has its lines, and on no other.
				expect(text.includes(dense("Despesas do mês")), `${left} rows, ${at + 1}`).toBe(
					(linesOn[at] ?? 0) > 0,
				);
			});
			expect(linesOn.at(-1), `${left} rows: the last page`).toBeGreaterThan(1);
		}
		expect([...counts].sort()).toEqual([1, 2]);
	});
});
