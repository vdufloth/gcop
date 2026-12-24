import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

/* Steps of the health forms ("Ficha de saúde"), by role and text only. */

/** The sections in the order of the paper, before "Responsável e conclusão". */
export const FORM_SECTIONS = [
	"Consulta",
	"Saúde geral",
	"Pré e pós-natal",
	"Padrão respiratório",
	"Saúde bucal",
	"Hábitos alimentares",
	"Aspectos psicossociais",
] as const;

/** Opens a tab of the patient's page. */
export async function openPatientTab(page: Page, name: string): Promise<void> {
	await page.getByRole("tab", { name }).click();
	await expect(page.getByRole("tab", { name, selected: true })).toBeVisible();
}

/** From the patient's page: starts the first form, or an update of the last one. */
export async function startForm(page: Page, button = "Preencher ficha"): Promise<void> {
	await page.getByRole("button", { name: button }).first().click();
	await expect(
		page.getByRole("heading", { name: /ficha de saúde$/, level: 1 }),
	).toBeVisible();
}

/** The group of a question, by the start of its text. */
export function question(page: Page, text: string): Locator {
	return page.getByRole("group", { name: text });
}

/** Marks (or clears) an option of a question. */
export async function answer(page: Page, text: string, option: string): Promise<void> {
	await question(page, text).getByRole("button", { name: option, exact: true }).click();
}

export async function expectSection(page: Page, title: string): Promise<void> {
	await expect(page.getByRole("heading", { name: title, level: 2 })).toBeVisible();
}

/** Goes on from the section on screen to `next`, marking it as gone through. */
export async function reviewSection(page: Page, next: string): Promise<void> {
	await page.getByRole("button", { name: "Conferida, próxima seção" }).click();
	await expectSection(page, next);
}

/** Goes through every section from `from` on, answering nothing more. */
export async function reviewFrom(
	page: Page,
	from: (typeof FORM_SECTIONS)[number],
): Promise<void> {
	const left = [...FORM_SECTIONS.slice(FORM_SECTIONS.indexOf(from) + 1)];
	for (const next of [...left, "Responsável e conclusão"]) {
		await reviewSection(page, next);
	}
}

/** Fills in who answered and completes the form; ends on its page. */
export async function completeForm(page: Page): Promise<void> {
	await page.getByLabel("Preenchida por").fill("Mãe Teste");
	await page.getByLabel("Parentesco").selectOption("Mãe");
	await page.getByLabel("RG").fill("12.345.678-9");
	await page.getByLabel("CPF").fill("52998224725");
	await page.getByRole("button", { name: "Concluir ficha" }).click();
	await expect(
		page.getByRole("heading", { name: /^Ficha de \d/, level: 1 }),
	).toBeVisible();
}

export async function expectDraftSaved(page: Page): Promise<void> {
	await expect(page.getByText("Rascunho salvo")).toBeVisible();
}
