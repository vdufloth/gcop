import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

/* Steps of "Editar cadastro", the patient's full registration, by role and text. */

/** Opens the full registration from the patient's page. */
export async function openRegistration(page: Page): Promise<void> {
	await page.getByRole("link", { name: "Editar cadastro" }).click();
	await expect(
		page.getByRole("heading", { name: "Editar cadastro", level: 1 }),
	).toBeVisible();
}

/** The block of a guardian: "Mãe", "Pai" or "Outro responsável". */
export function guardianBlock(page: Page, legend: string): Locator {
	return page.getByRole("group", { name: legend, exact: true });
}

/**
 * Fills fields by label, in the page or inside one guardian's block.
 *
 * Example: `await fillFields(guardianBlock(page, "Mãe"), { Nome: "Mãe Teste" })`.
 */
export async function fillFields(
	scope: Page | Locator,
	fields: Record<string, string>,
): Promise<void> {
	for (const [label, value] of Object.entries(fields)) {
		// The patient's own fields come before the guardians', which repeat labels.
		await scope.getByLabel(label, { exact: true }).first().fill(value);
	}
}

/** Saves and waits for the patient's page with the fresh data. */
export async function saveRegistration(page: Page, button = "Salvar"): Promise<void> {
	await page.getByRole("button", { name: button, exact: true }).click();
	await expect(page.getByText("Paciente salvo.")).toBeVisible();
	await expect(page.getByRole("link", { name: "Editar cadastro" })).toBeVisible();
}
