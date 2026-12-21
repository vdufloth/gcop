import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { openScreen, recordRows } from "./screen.ts";

/*
 * Steps of the patient screens (the list, the registration dialog and the
 * ficha), by role and text only.
 */

export interface PatientFields {
	name?: string;
	birthDate?: string;
	guardianName?: string;
	guardianPhone?: string;
	notes?: string;
}

const FIELD_LABELS: Record<keyof PatientFields, string> = {
	name: "Nome",
	birthDate: "Data de nascimento",
	guardianName: "Responsável",
	guardianPhone: "WhatsApp do responsável",
	notes: "Observações",
};

export async function openPatients(page: Page, slug: string): Promise<void> {
	await openScreen(page, `/${slug}/pacientes`, "Pacientes");
}

export function patientDialog(page: Page, title = "Novo paciente"): Locator {
	return page.getByRole("dialog", { name: title });
}

/** Fills the given fields of an open patient dialog. */
export async function fillPatient(
	dialog: Locator,
	fields: PatientFields,
): Promise<void> {
	for (const key of Object.keys(fields) as (keyof PatientFields)[]) {
		await dialog.getByLabel(FIELD_LABELS[key], { exact: true }).fill(fields[key] ?? "");
	}
}

/** Opens "Novo paciente" on the list and fills it; the caller submits. */
export async function startPatient(
	page: Page,
	fields: PatientFields,
): Promise<Locator> {
	await page.getByRole("button", { name: "Novo paciente" }).click();
	const dialog = patientDialog(page);
	await fillPatient(dialog, fields);
	return dialog;
}

/**
 * Registers a patient on the list and opens the ficha from the toast.
 *
 * Example: `await registerPatient(page, "oficina-pacientes", { name })`.
 */
export async function registerPatient(
	page: Page,
	slug: string,
	fields: PatientFields & { name: string },
): Promise<void> {
	await openPatients(page, slug);
	const dialog = await startPatient(page, fields);
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await expect(dialog).toBeHidden();
	await page.getByRole("button", { name: "Abrir ficha" }).click();
	await expect(
		page.getByRole("heading", { name: fields.name, level: 1 }),
	).toBeVisible();
}

/**
 * Searches the list by the patient's or the guardian's name (the search is a
 * form: it runs on "Buscar").
 */
export async function searchPatients(page: Page, query: string): Promise<void> {
	await page
		.getByRole("searchbox", { name: "Buscar paciente por nome ou responsável" })
		.fill(query);
	await page.getByRole("button", { name: "Buscar" }).click();
}

/**
 * The links of the patient list whose text starts with `name`: the whole card
 * on a phone, the name in the table's first column on wider screens.
 */
export function patientLinks(page: Page, name: string): Locator {
	return recordRows(page).getByRole("link", { name: new RegExp(`^${name}`) });
}

/** The rows (cards or table rows) of the patient list that mention `text`. */
export function patientRows(page: Page, text: string | RegExp): Locator {
	return recordRows(page).filter({ hasText: text });
}
