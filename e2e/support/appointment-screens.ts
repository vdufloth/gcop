import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { figureOf, openScreen, recordRows } from "./screen.ts";

/*
 * What the appointment and receipt specs do over and over: open a screen
 * ready for typing, fill the appointment form, register a receipt.
 */

type Scope = Page | Locator;

/**
 * Waits until React took over an element. The server sends the whole page as
 * HTML, so a field is visible before it works: what is typed into a controlled
 * field before that moment is thrown away when the app starts. React marks the
 * nodes it owns with `__react…` properties; that is what is looked for.
 *
 * `page.goto` and `page.reload` already wait for this (fixtures.ts); this is
 * for an element reached by moving inside the app, where nothing reloads.
 *
 * Example: `await interactive(page.getByRole("button", { name: "Salvar" }))`.
 */
export async function interactive(element: Locator): Promise<void> {
	const owned = () =>
		element.evaluate((node) =>
			Object.keys(node).some((key) => key.startsWith("__reactProps")),
		);
	await expect
		.poll(owned, { message: "the app has started on this element" })
		.toBe(true);
}

/**
 * Opens an address and waits for its heading (`page.goto` already waits for
 * the app to start); kept as the name the appointment specs use.
 *
 * Example: `await openReady(page, "/oficina-atendimentos/atendimentos", "Atendimentos")`.
 */
export function openReady(
	page: Page,
	path: string,
	heading: string | RegExp,
): Promise<void> {
	return openScreen(page, path, heading);
}

export interface AppointmentFields {
	/** ISO date; absent: the form's own (today, or the appointment's). */
	date?: string;
	procedure?: string;
	/** As typed: "250", "333,33". */
	amount?: string;
	material?: string;
	/** A partner's name, or "Sem parceiro". */
	partner?: string;
	/** As typed; "" empties the field (the partner's standard rate). */
	commission?: string;
	invoice?: boolean;
	/** False: ticked, but "ainda não emitida". */
	issued?: boolean;
	notes?: string;
}

async function fillText(form: Scope, label: string, value: string | undefined) {
	if (value === undefined) return;
	await form.getByLabel(label, { exact: true }).fill(value);
}

async function choose(form: Scope, label: string, option: string | undefined) {
	if (option === undefined) return;
	await form.getByLabel(label, { exact: true }).selectOption({ label: option });
}

/**
 * Fills the fields given, in the order the form shows them (the partner before
 * the commission: another partner starts the commission field over).
 *
 * Example: `await fillAppointment(page, { amount: "250", partner: "Parceira A", invoice: true })`.
 */
export async function fillAppointment(
	page: Page,
	fields: AppointmentFields,
): Promise<void> {
	await fillText(page, "Data", fields.date);
	await choose(page, "Procedimento", fields.procedure);
	await fillText(page, "Valor", fields.amount);
	await fillText(page, "Material a repassar", fields.material);
	await choose(page, "Parceiro", fields.partner);
	await fillText(page, "Comissão", fields.commission);
	if (fields.invoice !== undefined) {
		await page
			.getByRole("switch", { name: "Com nota fiscal" })
			.setChecked(fields.invoice);
	}
	if (fields.issued !== undefined) {
		await page.getByLabel("Nota já emitida").setChecked(fields.issued);
	}
	await fillText(page, "Observações", fields.notes);
}

/** Opens "Novo atendimento" of a clinic, ready for typing. */
export async function openNewAppointment(page: Page, slug: string): Promise<void> {
	await openReady(page, `/${slug}/atendimentos/novo`, "Novo atendimento");
}

/**
 * Registers a patient from the appointment form's picker ("Cadastrar novo
 * paciente") and leaves it chosen.
 *
 * Example: `await pickNewPatient(page, uniqueName(testInfo, "Paciente Novo"))`.
 */
export async function pickNewPatient(page: Page, name: string): Promise<void> {
	await page.getByLabel("Paciente", { exact: true }).fill(name);
	await page.getByRole("button", { name: "Cadastrar novo paciente" }).click();
	const dialog = page.getByRole("dialog", { name: "Novo paciente" });
	await expect(dialog.getByLabel("Nome", { exact: true })).toHaveValue(name);
	await dialog.getByRole("button", { name: "Cadastrar", exact: true }).click();
	await expect(dialog).toBeHidden();
	// The button that opened the dialog is gone: the focus goes on from the patient.
	await expect(page.getByRole("button", { name: "Trocar" })).toBeFocused();
}

/** The sections of an appointment's page; "Recebimentos" is on every one. */
export async function expectAppointmentPage(page: Page, who: string): Promise<void> {
	await expect(page.getByRole("heading", { name: who, level: 1 })).toBeVisible();
	await expect(page.getByRole("heading", { name: "Recebimentos" })).toBeVisible();
}

/** Saves the appointment form and waits for the appointment's page. */
export async function saveAppointmentForm(page: Page, who: string): Promise<void> {
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expectAppointmentPage(page, who);
}

/**
 * Creates an appointment for a patient registered on the spot and ends on the
 * appointment's page.
 *
 * Example: `await createAppointment(page, slug, name, { amount: "400", partner: "Parceira A" })`.
 */
export async function createAppointment(
	page: Page,
	slug: string,
	patientName: string,
	fields: AppointmentFields,
): Promise<void> {
	await openNewAppointment(page, slug);
	await pickNewPatient(page, patientName);
	await fillAppointment(page, fields);
	await saveAppointmentForm(page, patientName);
}

export interface ReceiptFields {
	amount?: string;
	date?: string;
	/** A payment method's name, or "Não informada". */
	method?: string;
	notes?: string;
}

/** The receipt dialog, new or edit. */
export function receiptDialog(page: Page, title = "Registrar recebimento"): Locator {
	return page.getByRole("dialog", { name: title });
}

export async function fillReceipt(
	dialog: Locator,
	fields: ReceiptFields,
): Promise<void> {
	await fillText(dialog, "Valor", fields.amount);
	await fillText(dialog, "Data", fields.date);
	await choose(dialog, "Forma de pagamento", fields.method);
	await fillText(dialog, "Observações", fields.notes);
}

/**
 * On an appointment's page: registers a receipt and waits for the dialog to close.
 * Without an amount, the suggested one (the balance) is saved.
 *
 * Example: `await receiveOnAppointmentPage(page, { amount: "100", method: "Pix" })`.
 */
export async function receiveOnAppointmentPage(
	page: Page,
	fields: ReceiptFields = {},
): Promise<void> {
	await page.getByRole("button", { name: "Registrar recebimento" }).click();
	const dialog = receiptDialog(page);
	await fillReceipt(dialog, fields);
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();
}

/**
 * The status badge of an appointment's page ("Em aberto", "Parcial", "Pago"). It sits
 * in the page's header, beside the title; "Em aberto" is also a card further
 * down, so the whole page cannot be searched.
 */
export async function expectStatus(page: Page, status: string): Promise<void> {
	const header = page.getByRole("main").locator("header");
	await expect(header.getByText(status, { exact: true })).toBeVisible();
}

export interface ForecastText {
	taxLabel: string;
	tax: string;
	commissionLabel: string;
	commission: string;
	transfer: string;
	profit: string;
}

/**
 * Checks the four forecast figures, in the form's preview or on the appointment's
 * page ("Previsto").
 *
 * Example: `await expectForecast(page, { taxLabel: "Imposto (6%)", tax: "R$ 15,00", … })`.
 */
export async function expectForecast(
	scope: Scope,
	expected: ForecastText,
): Promise<void> {
	await expect(figureOf(scope, expected.taxLabel)).toHaveText(expected.tax);
	await expect(figureOf(scope, expected.commissionLabel)).toHaveText(
		expected.commission,
	);
	await expect(figureOf(scope, "Repasse (comissão + material)")).toHaveText(
		expected.transfer,
	);
	await expect(figureOf(scope, "Lucro previsto")).toHaveText(expected.profit);
}

/** From this width on the form shows the preview as a sum, beside the fields. */
const SIDE_PREVIEW_FROM = 1024;

/**
 * Checks the preview of the appointment form as this window shows it: the four
 * figures on narrow screens, the sum down to the profit on wide ones.
 * `partner` is who the transfer goes to; null without a partner.
 *
 * Example: `await expectPreview(page, expected, "Parceira A")`.
 */
export async function expectPreview(
	page: Page,
	expected: ForecastText,
	partner: string | null,
): Promise<void> {
	const preview = page.getByRole("region", { name: "Prévia" });
	if ((page.viewportSize()?.width ?? 0) < SIDE_PREVIEW_FROM) {
		return expectForecast(preview, expected);
	}
	const line = (label: string) => figureOf(preview, label);
	await expect(line(`(−) ${expected.taxLabel}`)).toHaveText(expected.tax);
	await expect(line(`(−) ${expected.commissionLabel}`)).toHaveText(expected.commission);
	await expect(line("Lucro previsto")).toHaveText(expected.profit);
	if (partner === null) {
		await expect(preview.getByRole("term").filter({ hasText: "Repasse" })).toHaveCount(
			0,
		);
		return;
	}
	await expect(line(`Repasse a ${partner}:`)).toHaveText(expected.transfer);
}

/**
 * The rows of the lists inside the page's content (not the navigation): cards
 * on phones, table rows where the list is a table.
 */
export function listRows(page: Page): Locator {
	return recordRows(page);
}
