import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { brDate } from "../model/money.ts";
import { openScreen } from "./screen.ts";

/*
 * Readers and steps of the follow-up screens (Retornos, the lists on the home,
 * the ficha and the appointment detail), by role and text only.
 */

export const FOLLOW_UP_TABS = {
	overdue: "Atrasados",
	upcoming: "Próximos",
	undated: "Sem data",
	later: "Mais adiante",
	done: "Concluídos",
} as const;

export type FollowUpTabLabel = (typeof FOLLOW_UP_TABS)[keyof typeof FOLLOW_UP_TABS];

export const STATUS_LABELS = {
	unscheduled: "Não agendado",
	scheduled: "Agendado",
	attended: "Compareceu",
	dropped: "Desistiu",
} as const;

/**
 * How far a due date is, in the screen's words, written here on its own.
 *
 * Example: `dueWords(-3)` → "atrasado há 3 dias"; `dueWords(0)` → "hoje".
 */
export function dueWords(days: number): string {
	if (days === 0) return "hoje";
	if (days === 1) return "amanhã";
	if (days === -1) return "atrasado há 1 dia";
	return days < 0 ? `atrasado há ${-days} dias` : `em ${days} dias`;
}

/** The due line of an open follow-up: "Previsto para 20/03/2027 · em 5 dias". */
export function openDueLine(dueDate: string | null, days: number): string {
	if (dueDate === null) return "Sem data prevista";
	return `Previsto para ${brDate(dueDate)} · ${dueWords(days)}`;
}

export async function openFollowUps(page: Page, slug: string): Promise<void> {
	await openScreen(page, `/${slug}/retornos`, "Retornos");
}

export function tabOf(page: Page, label: FollowUpTabLabel): Locator {
	return page.getByRole("tab", { name: new RegExp(`^${label}`) });
}

/**
 * Shows a tab and waits until it is the selected one and has loaded: a dialog
 * changed before that would hold the navigation back, at a speed no person has.
 */
export async function showTab(page: Page, label: FollowUpTabLabel): Promise<void> {
	await tabOf(page, label).click();
	await expect(tabOf(page, label)).toHaveAttribute("aria-selected", "true");
	await expect(page.getByRole("main")).not.toHaveAttribute("aria-busy", "true");
}

/** The rows of the follow-up lists on screen (only the selected tab is rendered). */
export function followUpRows(page: Page): Locator {
	return page.getByRole("tabpanel").getByRole("listitem");
}

/**
 * The follow-up rows of a patient, anywhere on the screen, found by the link
 * with the patient's name.
 *
 * Example: `await expect(rowsOf(page, "Paciente Novo d0-0-1")).toHaveCount(1)`.
 */
export function rowsOf(page: Page, patientName: string): Locator {
	return page
		.getByRole("listitem")
		.filter({ has: page.getByRole("link", { name: patientName, exact: true }) });
}

/** The "Novo retorno" dialog, or any other follow-up dialog, by its title. */
export function followUpDialog(page: Page, title = "Novo retorno"): Locator {
	return page.getByRole("dialog", { name: title });
}

export interface FollowUpFields {
	dueDate?: string;
	status?: (typeof STATUS_LABELS)[keyof typeof STATUS_LABELS];
	notes?: string;
}

/** Fills what is given in an open follow-up dialog. */
export async function fillFollowUp(
	dialog: Locator,
	fields: FollowUpFields,
): Promise<void> {
	if (fields.dueDate !== undefined) {
		await dialog.getByLabel("Data prevista").fill(fields.dueDate);
	}
	if (fields.status) await dialog.getByLabel("Situação").selectOption(fields.status);
	if (fields.notes !== undefined) {
		await dialog.getByLabel("Observações").fill(fields.notes);
	}
}

/** Saves an open follow-up dialog and waits for it to close. */
export async function saveFollowUp(dialog: Locator): Promise<void> {
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expect(dialog).toBeHidden();
}

/**
 * Plans a follow-up with the "Novo retorno" button of the screen (the ficha
 * and the appointment detail already know the patient).
 *
 * Example: `await planFollowUp(page, { dueDate: "2027-03-20" })`.
 */
export async function planFollowUp(page: Page, fields: FollowUpFields): Promise<void> {
	await page.getByRole("button", { name: "Novo retorno" }).click();
	const dialog = followUpDialog(page);
	await fillFollowUp(dialog, fields);
	await saveFollowUp(dialog);
}
