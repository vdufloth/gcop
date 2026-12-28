import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { interactive, receiptDialog } from "./appointment-screens.ts";
import { openScreen } from "./screen.ts";

/* Registering other revenue through the screens. */

/** How many are still to arrive in "oficina-receitas" from the start. */
export const SEEDED_EXPECTED = 5;
/** A month of "oficina-receitas" with one receipt, which no test writes to. */
export const SEEDED_MONTH = "2027-05";

export interface RevenueFields {
	amount: string;
	description?: string;
	/** ISO date it is expected on; absent: it already arrived, today. */
	expected?: string;
	partner?: string;
	invoice?: boolean;
}

export async function openReceiptList(page: Page, slug: string): Promise<void> {
	await openScreen(page, `/${slug}/recebimentos`, "Recebimentos");
}

/** Opens "Registrar recebimento" on its "Outra receita" side. */
export async function openRevenueForm(page: Page): Promise<Locator> {
	await page.getByRole("button", { name: "Registrar recebimento" }).click();
	const dialog = receiptDialog(page);
	await dialog.getByRole("button", { name: "Outra receita", exact: true }).click();
	await interactive(dialog.getByLabel("Pagador"));
	return dialog;
}

/**
 * Registers other revenue of a payer created in the same form; ends on the list.
 *
 * Example: `await registerRevenue(page, slug, payer, { amount: "2.000" })`.
 */
export async function registerRevenue(
	page: Page,
	slug: string,
	payer: string,
	fields: RevenueFields,
): Promise<void> {
	await openReceiptList(page, slug);
	const dialog = await openRevenueForm(page);
	await dialog.getByLabel("Pagador").selectOption({ label: "Novo pagador…" });
	await dialog.getByLabel("Nome do pagador").fill(payer);
	await dialog.getByLabel("Descrição").fill(fields.description ?? "");
	await dialog.getByLabel("Valor", { exact: true }).fill(fields.amount);
	if (fields.expected) {
		await dialog.getByRole("switch", { name: "Já recebido" }).uncheck();
		await dialog.getByLabel("Previsto para").fill(fields.expected);
	}
	if (fields.invoice)
		await dialog.getByRole("switch", { name: "Com nota fiscal" }).check();
	if (fields.partner) {
		await dialog.getByLabel("Parceiro").selectOption({ label: fields.partner });
	}
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();
}
