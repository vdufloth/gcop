import type { Locator, Page } from "@playwright/test";
import {
	currentTerms,
	forecastOf,
	openEntries,
	receiptBreakdown,
	type Settlement,
	settlementOf,
} from "../model/calculator.ts";
import { CLINIC, ENTRIES, type ModelEntry, PATIENTS, PAYER } from "../model/dataset.ts";
import { brDate, brl, percent } from "../model/money.ts";
import { expectForecast, expectStatus, listRows } from "../support/entry-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import { figureOf, loosely, openScreen } from "../support/screen.ts";

/*
 * The seeded entries of "exemplo" as the lists and the entry pages show them,
 * against the independent calculator. Nothing here writes.
 */

const SLUG = CLINIC.slug;

function entryOf(key: string): ModelEntry {
	const entry = ENTRIES.find((each) => each.key === key);
	if (!entry) throw new Error(`Unknown entry "${key}"; expected a key of ENTRIES.`);
	return entry;
}

/** The patient of an appointment, or the payer of a contract. */
function whoOf(entry: ModelEntry): string {
	if (entry.kind === "contract") return PAYER;
	const patient = PATIENTS.find((each) => each.key === entry.patient);
	if (!patient) throw new Error(`Entry "${entry.key}" has no patient in PATIENTS.`);
	return patient.name;
}

/** "Recebido … · falta …", as a row says it. */
function settlementText(settled: Settlement): string {
	if (settled.received <= 0) return "Nada recebido";
	const received = `Recebido ${brl(settled.received)}`;
	if (settled.overpaid > 0) return `${received} · pago a mais ${brl(settled.overpaid)}`;
	return settled.open > 0 ? `${received} · falta ${brl(settled.open)}` : received;
}

async function expectRow(row: Locator, entry: ModelEntry): Promise<void> {
	const settled = settlementOf(entry.key);
	await expect(row).toContainText(whoOf(entry));
	await expect(row).toContainText(brDate(entry.date));
	await expect(row).toContainText(brl(entry.amount));
	await expect(row).toContainText(settlementText(settled));
	await expect(row.getByText(settled.status, { exact: true })).toBeVisible();
}

/**
 * A row of the month table (from `lg` on): one figure per column, after date,
 * who, what and partner.
 */
async function expectTableRow(row: Locator, entry: ModelEntry): Promise<void> {
	const settled = settlementOf(entry.key);
	const cells = row.getByRole("cell");
	await expect(cells.nth(1)).toHaveText(whoOf(entry));
	await expect(cells.nth(4)).toHaveText(brl(entry.amount));
	await expect(cells.nth(5)).toHaveText(brl(settled.received));
	const missing =
		settled.overpaid > 0
			? new RegExp(`^pago a mais\\s*${loosely(brl(settled.overpaid))}$`)
			: settled.open > 0
				? brl(settled.open)
				: "—";
	await expect(cells.nth(6)).toHaveText(missing);
	await expect(cells.nth(7)).toHaveText(currentTerms(entry).invoice ? "Sim" : "Não");
	await expect(row.getByText(settled.status, { exact: true })).toBeVisible();
}

const open = openEntries();
const openTotal = open.reduce((total, entry) => total + entry.open, 0);

test("the open-entries view lists every entry with a balance, oldest first @phone", async ({
	page,
}) => {
	// The old partial one, the contract of February, the one without receipts
	// in March and the one dated next month.
	expect(open.map((entry) => entry.key)).toEqual([
		"oldOpen",
		"contractFebruary",
		"noPartner",
		"nextMonth",
	]);
	await openScreen(page, `/${SLUG}/lancamentos/em-aberto`, "Em aberto");
	await expect(figureOf(page, "A receber")).toHaveText(brl(openTotal));
	await expect(page.getByText(`${open.length} lançamentos com saldo.`)).toBeVisible();
	const rows = listRows(page);
	await expect(rows).toHaveCount(open.length);
	for (const [index, { key }] of open.entries()) {
		await expectRow(rows.nth(index), entryOf(key));
	}
	// Nothing paid or overpaid in this view.
	await expect(page.getByRole("main")).not.toContainText("pago a mais");
});

test("the home lists the same open entries and links to the view with the same total @phone", async ({
	page,
}) => {
	await openScreen(page, `/${SLUG}`, /^Resumo de/);
	// The list right under its heading: the home has follow-up lists too.
	const rows = page
		.getByRole("heading", { name: "Lançamentos em aberto" })
		.locator("xpath=following-sibling::ul[1]")
		.getByRole("listitem");
	await expect(rows).toHaveCount(open.length);
	for (const [index, { key }] of open.entries()) {
		await expectRow(rows.nth(index), entryOf(key));
	}
	const link = page.getByRole("link", {
		name: `Ver ${open.length === 1 ? "o" : "os"} ${open.length} ${open.length === 1 ? "lançamento" : "lançamentos"} em aberto de todos os meses`,
	});
	await expect(link).toBeVisible();
	await expect(page.getByText(`(${brl(openTotal)} a receber)`)).toBeVisible();
	await link.click();
	await expect(figureOf(page, "A receber")).toHaveText(brl(openTotal));
});

const MONTHS = [...new Set(ENTRIES.map((entry) => entry.date.slice(0, 7)))];

for (const month of MONTHS) {
	const ofMonth = ENTRIES.filter((entry) => entry.date.startsWith(month));

	test(`the list of ${month} shows each entry's status and the month's totals`, async ({
		page,
	}) => {
		await openScreen(page, `/${SLUG}/lancamentos?month=${month}`, "Lançamentos");
		const rows = listRows(page);
		await expect(rows).toHaveCount(ofMonth.length);
		for (const entry of ofMonth) {
			// No two seeded entries of a month share a day.
			await expectTableRow(rows.filter({ hasText: brDate(entry.date) }), entry);
		}
		const settled = ofMonth.map((entry) => settlementOf(entry.key));
		const sum = (pick: (each: Settlement) => number) =>
			settled.reduce((total, each) => total + pick(each), 0);
		const billed = ofMonth.reduce((total, entry) => total + entry.amount, 0);
		await expect(figureOf(page, "Faturado")).toHaveText(brl(billed));
		await expect(figureOf(page, "Recebido destes lançamentos")).toHaveText(
			brl(sum((each) => each.received)),
		);
		await expect(figureOf(page, "Em aberto")).toHaveText(brl(sum((each) => each.open)));
	});
}

/** From the month list to the page of a seeded entry. */
async function openEntryPage(page: Page, entry: ModelEntry): Promise<void> {
	const month = entry.date.slice(0, 7);
	await openScreen(page, `/${SLUG}/lancamentos?month=${month}`, "Lançamentos");
	await listRows(page)
		.filter({ hasText: brDate(entry.date) })
		.getByRole("link")
		.click();
	await expect(page.getByRole("heading", { name: "Previsto" })).toBeVisible();
}

async function expectSettlement(page: Page, entry: ModelEntry): Promise<void> {
	const settled = settlementOf(entry.key);
	await expectStatus(page, settled.status);
	await expect(figureOf(page, "Valor")).toHaveText(brl(entry.amount));
	await expect(figureOf(page, "Recebido")).toHaveText(brl(settled.received));
	await expect(figureOf(page, "Em aberto")).toHaveText(brl(settled.open));
	const overpaid = page.getByText(`pago a mais ${brl(settled.overpaid)}`);
	await expect(overpaid).toHaveCount(settled.overpaid > 0 ? 1 : 0);
}

async function expectReceipts(page: Page, entry: ModelEntry): Promise<void> {
	for (const receipt of entry.receipts) {
		const { tax, commission, profit } = receiptBreakdown(receipt);
		// A follow-up of the entry may carry the same date: the receipt is the row with figures.
		const row = listRows(page)
			.filter({ hasText: `${brDate(receipt.date)} ·` })
			.filter({ hasText: "Imposto R$" });
		await expect(row).toContainText(receipt.method ?? "Forma não informada");
		await expect(row).toContainText(brl(receipt.amount));
		await expect(row).toContainText(
			`Imposto ${brl(tax)} · Comissão ${brl(commission)} · Lucro ${brl(profit)}`,
		);
	}
}

const DETAILED = [
	"twoMonths",
	"overpaid",
	"movedPartner",
	"zeroCommission",
	"contractFebruary",
	"noPartner",
];

for (const key of DETAILED) {
	test(`the page of the entry "${key}" shows its forecast, its situation and its receipts`, async ({
		page,
	}) => {
		const entry = entryOf(key);
		const terms = currentTerms(entry);
		const forecast = forecastOf(key);
		await openEntryPage(page, entry);
		await expect(
			page.getByRole("heading", { name: whoOf(entry), level: 1 }),
		).toBeVisible();
		await expectSettlement(page, entry);
		await expectForecast(page, {
			taxLabel: terms.invoice ? "Imposto (6%)" : "Imposto (sem nota)",
			tax: brl(forecast.tax),
			commissionLabel: `Comissão (${percent(terms.commissionBps)})`,
			commission: brl(forecast.commission),
			transfer: brl(forecast.transfer),
			profit: brl(forecast.profit),
		});
		await expect(figureOf(page, "Material a repassar")).toHaveText(brl(entry.material));
		await expectReceipts(page, entry);
	});
}
