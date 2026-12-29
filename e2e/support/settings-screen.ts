import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { clinicPath, openScreen } from "./screen.ts";

/*
 * Readers and actions of the Configurações screen and of the appointment form's
 * pickers, by role and label only.
 */

export type SettingsTab =
	| "Clínica"
	| "Parceiros"
	| "Pagadores"
	| "Procedimentos"
	| "Formas de pagamento"
	| "Plano de contas"
	| "Usuários";

/** Opens Configurações of a clinic on the given tab. */
export async function openSettings(
	page: Page,
	slug: string,
	tab: SettingsTab = "Clínica",
): Promise<void> {
	await openScreen(page, clinicPath(slug, "/configuracoes"), "Configurações");
	if (tab !== "Clínica") await pickArea(page, tab);
}

/** The list that stands for the tabs where they do not fit (below 1024 px). */
export function areaList(page: Page): Locator {
	return page.getByRole("combobox", { name: "Área", exact: true });
}

/** Goes to an area of Configurações: by its tab or, on a phone, in the list. */
export async function pickArea(page: Page, name: string): Promise<void> {
	const list = areaList(page);
	if (await list.isVisible()) {
		await list.selectOption({ label: name });
		await expect(page.getByRole("tabpanel", { name, exact: true })).toBeVisible();
		return;
	}
	await page.getByRole("tab", { name, exact: true }).click();
	await expect(
		page.getByRole("tab", { name, exact: true, selected: true }),
	).toBeVisible();
}

/** The table row of a registration, by its exact name. */
export function settingsRow(page: Page, name: string): Locator {
	return page
		.getByRole("row")
		.filter({ has: page.getByRole("cell").getByText(name, { exact: true }) });
}

/** The "Ativo" switch of a registration. */
export function activeSwitch(page: Page, name: string): Locator {
	return page.getByRole("switch", { name: `${name}: ativo`, exact: true });
}

/** Fills the open dialog's fields and saves; the caller checks what came of it. */
export async function submitDialog(
	page: Page,
	fields: Record<string, string>,
): Promise<void> {
	const dialog = page.getByRole("dialog");
	for (const [label, value] of Object.entries(fields)) {
		await dialog.getByLabel(label, { exact: true }).fill(value);
	}
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
}

/** Registers a partner through the screen (the Parceiros tab must be open). */
export async function addPartner(
	page: Page,
	name: string,
	commission: string,
): Promise<void> {
	await page.getByRole("button", { name: "Novo parceiro" }).click();
	await submitDialog(page, { Nome: name, Comissão: commission });
	await expect(settingsRow(page, name)).toBeVisible();
	await expect(page.getByRole("dialog")).toBeHidden();
}

/** Registers a procedure or payment method (its tab must be open). */
export async function addNamedItem(
	page: Page,
	addLabel: string,
	name: string,
): Promise<void> {
	await page.getByRole("button", { name: addLabel }).click();
	await submitDialog(page, { Nome: name });
	await expect(settingsRow(page, name)).toBeVisible();
	await expect(page.getByRole("dialog")).toBeHidden();
}

/**
 * Sets the clinic's tax rate and waits for the save. Writing the value it
 * already has is harmless, so tests set the rate they need instead of trusting
 * what an earlier test left.
 *
 * Example: `await setClinicTaxRate(page, "oficina-percentuais", "10")`.
 */
export async function setClinicTaxRate(
	page: Page,
	slug: string,
	percent: string,
): Promise<void> {
	await openSettings(page, slug);
	await page.getByLabel("Alíquota de nota fiscal").fill(percent);
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(page.getByText("Configurações salvas.").first()).toBeVisible();
}

/** Opens the new-appointment form of a clinic. */
export async function openNewAppointment(page: Page, slug: string): Promise<void> {
	await openScreen(page, clinicPath(slug, "/atendimentos/novo"), "Novo atendimento");
}

/** The texts of a select's options, as the person reads them. */
export async function optionTexts(select: Locator): Promise<string[]> {
	const texts = await select.getByRole("option").allTextContents();
	return texts.map((text) => text.trim());
}
