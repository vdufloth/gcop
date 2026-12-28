import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { brl, percent } from "../model/money.ts";
import {
	expectForecast as expectForecastText,
	expectPreview as expectPreviewText,
	type ForecastText,
} from "./appointment-screens.ts";
import { clinicPath, openScreen } from "./screen.ts";
import { openNewAppointment } from "./settings-screen.ts";

/*
 * The appointment form and the appointment's page as far as the frozen-rates spec needs
 * them: creating an appointment and reading its forecast and its receipts.
 */

export interface NewAppointment {
	/** An existing patient, typed in the picker. */
	patient: string;
	amount: string;
	/** The partner's name, or null for "Sem parceiro". */
	partner: string | null;
	invoice: boolean;
	/** "Recebido agora": the amount received with the appointment. */
	receivedNow?: string;
}

async function setSwitch(toggle: Locator, on: boolean): Promise<void> {
	const state = await toggle.getAttribute("aria-checked");
	if ((state === "true") !== on) await toggle.click();
	await expect(toggle).toHaveAttribute("aria-checked", String(on));
}

/** Fills the new-appointment form without saving, so the preview can be read. */
export async function fillAppointment(
	page: Page,
	slug: string,
	appointment: NewAppointment,
): Promise<void> {
	await openNewAppointment(page, slug);
	await page.getByLabel("Paciente", { exact: true }).fill(appointment.patient);
	await page.getByRole("option", { name: appointment.patient }).first().click();
	await page.getByLabel("Valor", { exact: true }).fill(appointment.amount);
	await page
		.getByLabel("Parceiro", { exact: true })
		.selectOption(appointment.partner === null ? "" : { label: appointment.partner });
	await setSwitch(
		page.getByRole("switch", { name: "Com nota fiscal" }),
		appointment.invoice,
	);
	if (appointment.receivedNow === undefined) return;
	await setSwitch(page.getByRole("switch", { name: "Recebido agora" }), true);
	await page.getByLabel("Valor recebido").fill(appointment.receivedNow);
}

/** Saves the filled form and waits for the appointment's page. */
export async function saveNewAppointment(page: Page): Promise<void> {
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Previsto" })).toBeVisible();
}

/** Opens the page of the only appointment a patient has in a month. */
export async function openAppointmentOf(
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
	/** Null: the appointment has no invoice. */
	taxBps: number | null;
	tax: number;
	/** Null: the appointment has no partner (the label still says 0%). */
	commissionBps: number;
	commission: number;
	transfer: number;
	profit: number;
}

function forecastText(figures: ForecastFigures): ForecastText {
	return {
		taxLabel:
			figures.taxBps === null
				? "Imposto (sem nota)"
				: `Imposto (${percent(figures.taxBps)})`,
		tax: brl(figures.tax),
		commissionLabel: `Comissão (${percent(figures.commissionBps)})`,
		commission: brl(figures.commission),
		transfer: brl(figures.transfer),
		profit: brl(figures.profit),
	};
}

/** Checks the four forecast figures and the rates written in their labels. */
export async function expectForecast(
	scope: Page | Locator,
	figures: ForecastFigures,
): Promise<void> {
	await expectForecastText(scope, forecastText(figures));
}

/** The same in the form's preview; `partner` as in `appointment-screens.ts`. */
export async function expectPreview(
	page: Page,
	figures: ForecastFigures,
	partner: string | null,
): Promise<void> {
	await expectPreviewText(page, forecastText(figures), partner);
}

/** The line of a receipt's commission, as the lists write it. */
export function receiptFigures(commission: number): string {
	return `Comissão ${brl(commission)}`;
}
