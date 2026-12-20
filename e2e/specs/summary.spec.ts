import type { Locator, Page } from "@playwright/test";
import {
	fixedCostLines,
	type MonthSummary,
	monthSummary,
	receivedByMethod,
	revenueByKind,
	revenueByProcedure,
	type TransferKey,
	transferKeysOf,
	type YearTotals,
	yearStatement,
} from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, CURRENT_YEAR, PARTNERS } from "../model/dataset.ts";
import { brl, monthName, plain } from "../model/money.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	figureOf,
	lineOf,
	openScreen,
	readTable,
	sectionOf,
} from "../support/screen.ts";

/*
 * Resumo: the year table, the month detail and the figures they share with the
 * home screen, all against the independent calculator. Read-only on "exemplo".
 */

const YEAR_PATH = `/${CLINIC.slug}/resumo`;
const monthPath = (month: string) => `${YEAR_PATH}/${month}`;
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
		row.revenue,
		row.received,
		row.tax,
		row.commission,
		row.material,
		...keys.map((key) => transferIn(row, key)),
		row.profitBeforeFixedCosts,
		row.fixedCosts,
		row.netProfit,
		row.open,
		...(overpaid ? [row.overpaid] : []),
	];
}

function columnLabels(keys: TransferKey[], overpaid: boolean): string[] {
	return [
		"Lançamentos",
		"Faturamento",
		"Recebido",
		"Imposto",
		"Comissões",
		"Material",
		...keys.map(transferLabel),
		"Lucro antes dos custos fixos",
		"Custos fixos",
		"Lucro líquido",
		"Em aberto",
		...(overpaid ? ["Pago a mais"] : []),
	];
}

/** A table row as the screen writes it: counts as they are, money without "R$". */
function tableRow(
	label: string,
	row: MonthSummary | YearTotals,
	keys: TransferKey[],
	overpaid: boolean,
): string[] {
	return [label, String(row.entries), ...figuresOf(row, keys, overpaid).map(plain)];
}

function monthRowLabel(month: MonthSummary): string {
	const name = MONTH_LABELS[Number(month.month.slice(5)) - 1];
	// No space: the screen sets "(previsão)" apart with a margin, not a character.
	return month.forecast ? `${name}(previsão)` : name;
}

async function openYear(page: Page, year: number): Promise<void> {
	await page.goto(`${YEAR_PATH}?year=${year}`);
	await expect(
		page.getByRole("heading", { name: "Resumo", exact: true }),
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

test.describe("year table", () => {
	test("2027 lists every month and adds only the months up to March", async ({
		page,
	}) => {
		const statement = yearStatement(CURRENT_YEAR);
		const keys = transferKeysOf(statement.months);
		await openYear(page, CURRENT_YEAR);
		const { headers, rows } = await readTable(page.getByRole("table"));

		expect(headers).toEqual(["Mês", ...columnLabels(keys, statement.overpaid)]);
		const months = statement.months.map((month) =>
			tableRow(monthRowLabel(month), month, keys, statement.overpaid),
		);
		// rows[0] is the header row: it has no row header and no cells of its own.
		expect(rows.slice(-13, -1)).toEqual(months);
		if (statement.totals === null) throw new Error("2027 must have totals.");
		expect(rows.at(-1)).toEqual(
			tableRow("2027 até março", statement.totals, keys, statement.overpaid),
		);
	});

	test("forecast months carry revenue and fixed costs but stay out of the totals", () => {
		// Guards the dataset itself: without a forecast month that has figures,
		// the totals test above could not tell "up to March" from "whole year".
		const statement = yearStatement(CURRENT_YEAR);
		const april = statement.months[3];
		expect(april.forecast).toBe(true);
		expect(april.revenue).toBeGreaterThan(0);
		expect(april.fixedCosts).toBeGreaterThan(0);
		const wholeYear = statement.months.reduce(
			(total, month) => total + month.revenue,
			0,
		);
		expect(statement.totals?.revenue).toBe(wholeYear - april.revenue);
	});

	test("a past year adds its twelve months and has no forecast", async ({ page }) => {
		const statement = yearStatement(CURRENT_YEAR - 1);
		const keys = transferKeysOf(statement.months);
		await openYear(page, CURRENT_YEAR - 1);
		const { headers, rows } = await readTable(page.getByRole("table"));

		expect(headers).toEqual(["Mês", ...columnLabels(keys, statement.overpaid)]);
		if (statement.totals === null) throw new Error("2026 must have totals.");
		expect(rows.at(-1)).toEqual(
			tableRow("2026", statement.totals, keys, statement.overpaid),
		);
		const december = statement.months[11];
		expect(rows.at(-2)).toEqual(
			tableRow("Dezembro", december, keys, statement.overpaid),
		);
		await expect(page.getByText("(previsão)")).toHaveCount(0);
	});

	test("a year that has not started is all forecast and has no totals row", async ({
		page,
	}) => {
		await openYear(page, CURRENT_YEAR + 1);
		const table = page.getByRole("table");
		await expect(table.getByText("(previsão)")).toHaveCount(12);
		await expect(table.getByRole("rowheader")).toHaveCount(12);
		await expect(table).toHaveAccessibleName(`Resumo de ${CURRENT_YEAR + 1}`);
		await expect(table).toHaveAccessibleDescription(/O ano ainda não começou/);
	});

	test("the month's name opens its detail", async ({ page }) => {
		await openYear(page, CURRENT_YEAR);
		await page.getByRole("link", { name: "Fevereiro", exact: true }).click();
		await expect(
			page.getByRole("heading", { name: "Resumo de fevereiro de 2027" }),
		).toBeVisible();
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
		await expect(figureOf(totals, "Lançamentos")).toHaveText(
			String(statement.totals.entries),
		);
		for (const [index, label] of labels.entries()) {
			await expect(figureOf(totals, label)).toHaveText(brl(figures[index]));
		}

		const realized = sectionOf(page, "Mês a mês").getByRole("heading", { level: 3 });
		await expect(realized).toHaveText(["Março", "Fevereiro", "Janeiro"]);
		const forecast = sectionOf(page, "Previsão").getByRole("heading", { level: 3 });
		await expect(forecast).toHaveText(MONTH_LABELS.slice(3));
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

test("the overpayment shows in the year: a column of the table and a note on the month's card @phone", async ({
	page,
	isPhone,
}) => {
	const statement = yearStatement(CURRENT_YEAR);
	const january = statement.months[0];
	// Guards the dataset: without an overpaid entry nothing here is tested.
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
	const { headers, rows } = await readTable(page.getByRole("table"));
	expect(headers.at(-1)).toBe("Pago a mais");
	const row = rows.find((each) => each[0] === "Janeiro") ?? [];
	expect(row.at(-1)).toBe(plain(january.overpaid));
});

test.describe("month detail", () => {
	for (const month of ["2027-01", "2027-02", "2027-03"]) {
		test(`${month}: cards and result lines @phone`, async ({ page }) => {
			const expected = monthSummary(month);
			await openMonth(page, month);
			await expectCards(page, expected);
			await expectResult(page, expected);
		});

		test(`${month}: transfers, kinds, procedures, methods and fixed costs`, async ({
			page,
		}) => {
			await openMonth(page, month);
			await expectTransfers(page, monthSummary(month));
			await expectKinds(page, month);
			await expectBreakdowns(page, month);
			await expectFixedCosts(page, month);
		});
	}

	test("the home cards, the year table and the month detail agree to the cent", async ({
		page,
	}) => {
		await openScreen(page, `/${CLINIC.slug}`, "Resumo de março de 2027");
		const home = await cardTexts(page);
		await page.getByRole("link", { name: "Ver o resumo do mês" }).click();
		await expect(
			page.getByRole("heading", { name: "Resumo de março de 2027" }),
		).toBeVisible();
		const detail = await cardTexts(page);
		expect(detail).toEqual(home);

		await openYear(page, CURRENT_YEAR);
		const { headers, rows } = await readTable(page.getByRole("table"));
		const march = rows.find((row) => row[0] === "Março") ?? [];
		const inTable = ["Faturamento", "Recebido", "Em aberto", "Lucro líquido"].map(
			(label) => `R$ ${march[headers.indexOf(label)]}`.replace("R$ -", "-R$ "),
		);
		expect(inTable).toEqual(home.map((text) => text.replace(/\s+/g, " ")));
	});

	test("the overpaid note shows only in the month of the overpaid entry", async ({
		page,
	}) => {
		// January has the overpaid entry; March has none: the note must follow the month.
		const january = monthSummary("2027-01");
		expect(january.overpaid).toBeGreaterThan(0);
		await openMonth(page, "2027-01");
		await expect(page.getByText(`pago a mais ${brl(january.overpaid)}`)).toBeVisible();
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
			await expect(page.getByRole("button", { name: "Sair" }).first()).toBeVisible();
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
		["(=) Lucro antes dos custos fixos", month.profitBeforeFixedCosts],
		["(−) Custos fixos", month.fixedCosts],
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

async function expectKinds(page: Page, month: string): Promise<void> {
	const kinds = revenueByKind(month);
	const summary = monthSummary(month);
	const table = sectionOf(page, "Atendimentos e contratos").getByRole("table");
	const { rows } = await readTable(table);
	const entries = (count: number) =>
		count === 1 ? "1 lançamento" : `${count} lançamentos`;
	expect(rows).toEqual([
		[
			`Atendimentos ${entries(kinds.appointment.entries)}`,
			brl(kinds.appointment.billed),
			brl(kinds.appointment.received),
		],
		[
			`Contratos e outras receitas ${entries(kinds.contract.entries)}`,
			brl(kinds.contract.billed),
			brl(kinds.contract.received),
		],
		["Total", brl(summary.revenue), brl(summary.received)],
	]);
}

async function expectBreakdowns(page: Page, month: string): Promise<void> {
	const procedures = Object.entries(revenueByProcedure(month));
	const byProcedure = sectionOf(page, "Faturamento por procedimento");
	for (const [label, line] of procedures) {
		await expect(lineOf(byProcedure, label, brl(line.billed))).toBeVisible();
	}
	await expect(byProcedure.getByRole("listitem")).toHaveCount(procedures.length);

	const methods = Object.entries(receivedByMethod(month));
	const byMethod = sectionOf(page, "Recebido por forma de pagamento");
	for (const [label, line] of methods) {
		await expect(lineOf(byMethod, label, brl(line.received))).toBeVisible();
	}
	await expect(byMethod.getByRole("listitem")).toHaveCount(methods.length);
}

async function expectFixedCosts(page: Page, month: string): Promise<void> {
	const lines = fixedCostLines(month);
	const costs = sectionOf(page, "Custos fixos do mês");
	for (const line of lines) {
		const row = lineOf(costs, line.description, brl(line.amount));
		await expect(row).toBeVisible();
		const typed = row.getByText("valor do mês");
		await expect(typed).toHaveCount(line.source === "override" ? 1 : 0);
	}
	const total = lines.reduce((sum, line) => sum + line.amount, 0);
	await expect(lineOf(costs, "Total", brl(total))).toBeVisible();
	await expect(costs.getByRole("listitem")).toHaveCount(lines.length + 1);
}
