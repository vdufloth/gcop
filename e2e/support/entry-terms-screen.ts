import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { brl, percent } from "../model/money.ts";
import { clinicPath, figureOf, openScreen } from "./screen.ts";
import { openNewEntry } from "./settings-screen.ts";

/*
 * The entry form and the entry's page as far as the frozen-rates spec needs
 * them: creating an appointment and reading its forecast and its receipts.
 */

export interface NewAppointment {
	/** An existing patient, typed in the picker. */
	patient: string;
	amount: string;
	/** The partner's name, or null for "Sem parceiro". */
	partner: string | null;
	invoice: boolean;
	/** "Recebido agora": the amount received with the entry. */
	receivedNow?: string;
}

async function setSwitch(toggle: Locator, on: boolean): Promise<void> {
	const state = await toggle.getAttribute("aria-checked");
	if ((state === "true") !== on) await toggle.click();
	await expect(toggle).toHaveAttribute("aria-checked", String(on));
}

/** Fills the new-entry form without saving, so the preview can be read. */
export async function fillAppointment(
	page: Page,
	slug: string,
	entry: NewAppointment,
): Promise<void> {
	await openNewEntry(page, slug);
	await page.getByLabel("Paciente", { exact: true }).fill(entry.patient);
	await page.getByRole("option", { name: entry.patient }).first().click();
	await page.getByLabel("Valor", { exact: true }).fill(entry.amount);
	await page
		.getByLabel("Parceiro", { exact: true })
		.selectOption(entry.partner === null ? "" : { label: entry.partner });
	await setSwitch(page.getByRole("switch", { name: "Com nota fiscal" }), entry.invoice);
	if (entry.receivedNow === undefined) return;
	await setSwitch(page.getByRole("switch", { name: "Recebido agora" }), true);
	await page.getByLabel("Valor recebido").fill(entry.receivedNow);
}

/** Saves the filled form and waits for the entry's page. */
export async function saveNewEntry(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Previsto" })).toBeVisible();
}

/** Opens the page of the only entry a patient has in a month. */
export async function openEntryOf(
	page: Page,
	slug: string,
	month: string,
	patient: string,
): Promise<void> {
	await openScreen(
		page,
		clinicPath(slug, `/atendimentos?month=${month}`),
		"Atendimentos",
	);
	await page.getByRole("link", { name: new RegExp(patient) }).click();
	await expect(page.getByRole("heading", { name: "Previsto" })).toBeVisible();
}

export interface ForecastFigures {
	/** Null: the entry has no invoice. */
	taxBps: number | null;
	tax: number;
	/** Null: the entry has no partner (the label still says 0%). */
	commissionBps: number;
	commission: number;
	transfer: number;
	profit: number;
}

/** Checks the four forecast figures and the rates written in their labels. */
export async function expectForecast(
	scope: Page | Locator,
	figures: ForecastFigures,
): Promise<void> {
	const taxLabel =
		figures.taxBps === null
			? "Imposto (sem nota)"
			: `Imposto (${percent(figures.taxBps)})`;
	await expect(figureOf(scope, taxLabel)).toHaveText(brl(figures.tax));
	await expect(
		figureOf(scope, `Comissão (${percent(figures.commissionBps)})`),
	).toHaveText(brl(figures.commission));
	await expect(figureOf(scope, "Repasse (comissão + material)")).toHaveText(
		brl(figures.transfer),
	);
	await expect(figureOf(scope, "Lucro previsto")).toHaveText(brl(figures.profit));
}

/** The line of a receipt's tax, commission and profit, as the lists write it. */
export function receiptFigures(
	tax: number,
	commission: number,
	profit: number,
): string {
	return `Imposto ${brl(tax)} · Comissão ${brl(commission)} · Lucro ${brl(profit)}`;
}
