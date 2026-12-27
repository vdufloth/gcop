import type { Locator, Page } from "@playwright/test";
import {
	invoicesOf,
	invoiceTax,
	monthSummary,
	pendingInvoices,
} from "../model/calculator.ts";
import { CLINIC, CURRENT_MONTH, OTHER_REVENUES, PAYER } from "../model/dataset.ts";
import { brDate, brl } from "../model/money.ts";
import {
	createAppointment,
	fillEntry,
	interactive,
	openNewEntry,
	pickNewPatient,
	receiptDialog,
	saveEntryForm,
} from "../support/entry-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import { figureOf, openScreen, sectionOf, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Invoices ("notas fiscais"): registered with what they are for or later, the
 * list of what is still to be issued, and the figures that come from them. The
 * lists of "exemplo" are only read; the tests that write have records of their
 * own in the workshop.
 */

const SLUG = WORKSHOPS.invoices.slug;

const rowsOf = (section: Locator) => section.getByRole("listitem");

async function openInvoices(page: Page, slug: string, month?: string) {
	const query = month ? `?month=${month}` : "";
	await openScreen(page, `/${slug}/notas-fiscais${query}`, "Notas fiscais");
}

/** The invoices on an appointment's page. */
const entryInvoices = (page: Page) => sectionOf(page, "Notas fiscais");

function pendingRow(page: Page, who: string): Locator {
	return rowsOf(sectionOf(page, "Notas a emitir")).filter({ hasText: who });
}

test.describe("the screen, on the read-only clinic", () => {
	test("lists what is still to be issued, the oldest first @phone", async ({
		page,
	}) => {
		await openInvoices(page, CLINIC.slug);
		const expected = pendingInvoices();
		const rows = rowsOf(sectionOf(page, "Notas a emitir"));
		await expect(rows).toHaveCount(expected.length);
		for (const [index, { date, amount, missing }] of expected.entries()) {
			await expect(rows.nth(index)).toContainText(brDate(date));
			await expect(rows.nth(index)).toContainText(brl(missing));
			const partly = rows.nth(index).getByText(`falta emitir de ${brl(amount)}`);
			await expect(partly).toHaveCount(missing < amount ? 1 : 0);
		}
	});

	test("lists the month's invoices with their tax, and the totals @phone", async ({
		page,
	}) => {
		await openInvoices(page, CLINIC.slug);
		const month = monthSummary(CURRENT_MONTH);
		await expect(figureOf(page, "Faturamento")).toHaveText(brl(month.revenue));
		await expect(figureOf(page, "Imposto")).toHaveText(brl(month.tax));
		const invoices = invoicesOf(CURRENT_MONTH);
		const rows = rowsOf(sectionOf(page, "Emitidas em março de 2027"));
		await expect(rows).toHaveCount(invoices.length);
		for (const [index, invoice] of invoices.entries()) {
			const row = rows.nth(index);
			await expect(row).toContainText(`Emitida em ${brDate(invoice.issued)}`);
			await expect(row).toContainText(brl(invoice.amount));
			await expect(row).toContainText(`Imposto ${brl(invoiceTax(invoice))}`);
			await expect(row).toContainText(PAYER);
			const what = OTHER_REVENUES.find(({ key }) => key === invoice.of);
			await expect(row).toContainText(what?.description ?? "");
			if (invoice.number) await expect(row).toContainText(`nº ${invoice.number}`);
		}
	});
});

test.describe("together with the appointment", () => {
	test("ticking the switch is enough: issued today, for the whole value @phone", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Nota");
		await openNewEntry(page, SLUG);
		await pickNewPatient(page, patient);
		await fillEntry(page, { amount: "250", invoice: true });
		const line = page.getByRole("region", { name: "Nota fiscal", exact: true });
		await expect(line).toContainText("Emitida hoje · R$ 250,00");
		// Untouched, it follows the value.
		await fillEntry(page, { amount: "300" });
		await expect(line).toContainText("Emitida hoje · R$ 300,00");
		await saveEntryForm(page, patient);

		const rows = rowsOf(entryInvoices(page));
		await expect(rows).toHaveCount(1);
		await expect(rows).toContainText("Emitida em 15/03/2027");
		await expect(rows).toContainText("R$ 300,00");
		await expect(rows).toContainText("Imposto R$ 18,00");
		await expect(entryInvoices(page)).not.toContainText("Falta emitir");
	});

	test("the date, the amount and the number can be changed on the way", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Parcela");
		await openNewEntry(page, SLUG);
		await pickNewPatient(page, patient);
		await fillEntry(page, { amount: "300", invoice: true });
		await page.getByRole("button", { name: "Mudar data, valor ou número" }).click();
		const amount = page.getByLabel("Valor da nota");
		await expect(amount).toHaveValue("300,00");
		// Typed key by key: the field keeps the focus and what was typed.
		await amount.clear();
		await amount.pressSequentially("100");
		await page.getByLabel("Emitida em").fill("2027-03-01");
		await page.getByLabel("Número (opcional)").fill("55");
		await expect(amount).toHaveValue("100,00");
		await saveEntryForm(page, patient);

		await expect(rowsOf(entryInvoices(page))).toContainText(
			"Emitida em 01/03/2027 · nº 55",
		);
		await expect(entryInvoices(page)).toContainText("Falta emitir R$ 200,00.");
	});

	test("not issued yet waits in the list, and one tap issues it, with a way back", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Pendente");
		await createAppointment(page, SLUG, patient, {
			amount: "180",
			invoice: true,
			issued: false,
		});
		await expect(entryInvoices(page)).toContainText("Falta emitir R$ 180,00.");

		await openInvoices(page, SLUG);
		const waiting = pendingRow(page, patient);
		await waiting.getByRole("button", { name: /^Emitida hoje/ }).click();
		await expect(waiting).toHaveCount(0);
		const issued = rowsOf(sectionOf(page, "Emitidas em março de 2027")).filter({
			hasText: patient,
		});
		await expect(issued).toContainText("Emitida em 15/03/2027");

		await page.getByRole("button", { name: "Desfazer" }).click();
		await expect(waiting).toBeVisible();
		await expect(issued).toHaveCount(0);
	});
});

test.describe("on the appointment's page", () => {
	test("a nota is registered for what is missing, edited and deleted", async ({
		page,
	}, testInfo) => {
		const patient = uniqueName(testInfo, "Paciente Notas");
		await createAppointment(page, SLUG, patient, {
			amount: "400",
			invoice: true,
			issued: false,
		});
		const section = entryInvoices(page);
		await section.getByRole("button", { name: "Registrar nota" }).click();
		const dialog = page.getByRole("dialog", { name: "Registrar nota fiscal" });
		await expect(dialog.getByLabel("Valor da nota")).toHaveValue("400,00");
		await dialog.getByLabel("Valor da nota").fill("150");
		await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(section).toContainText("Falta emitir R$ 250,00.");

		await section.getByRole("button", { name: /^Editar nota/ }).click();
		const edit = page.getByRole("dialog", { name: "Editar nota fiscal" });
		await edit.getByLabel("Valor da nota").fill("450");
		await edit.getByRole("button", { name: "Salvar", exact: true }).click();
		await expect(section).toContainText(
			"As notas passam em R$ 50,00 do valor do atendimento.",
		);

		// With an invoice, the appointment stays; without it, it can go.
		const remove = page.getByRole("button", { name: "Excluir", exact: true });
		await remove.click();
		await expect(page.getByRole("dialog")).toContainText("Ele tem 1 nota fiscal.");
		await page.getByRole("button", { name: "Fechar" }).click();
		await section.getByRole("button", { name: /^Excluir nota/ }).click();
		const question = page.getByRole("dialog", { name: "Excluir nota fiscal?" });
		await question.getByRole("button", { name: "Excluir", exact: true }).click();
		await expect(section).toContainText("Nenhuma nota registrada.");
	});
});

test("other revenue still expected can have its nota, reached from its form", async ({
	page,
}, testInfo) => {
	const payer = uniqueName(testInfo, "Pagador Nota");
	await openScreen(page, `/${SLUG}/recebimentos`, "Recebimentos");
	await page.getByRole("button", { name: "Registrar recebimento" }).click();
	const dialog = receiptDialog(page);
	await dialog.getByRole("button", { name: "Outra receita", exact: true }).click();
	await interactive(dialog.getByLabel("Pagador"));
	await dialog.getByLabel("Pagador").selectOption({ label: "Novo pagador…" });
	await dialog.getByLabel("Nome do pagador").fill(payer);
	await dialog.getByLabel("Valor", { exact: true }).fill("900");
	await dialog.getByLabel("Já recebido").uncheck();
	await dialog.getByLabel("Com nota fiscal").check();
	await expect(dialog).toContainText("Emitida hoje · R$ 900,00");
	await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(dialog).toBeHidden();

	const waiting = rowsOf(sectionOf(page, "Outras receitas a receber")).filter({
		hasText: payer,
	});
	await waiting.getByRole("button", { name: /^Editar/ }).click();
	const edit = page.getByRole("dialog", { name: "Editar valor a receber" });
	await edit.getByRole("button", { name: "Notas fiscais…" }).click();
	const notes = page.getByRole("dialog", { name: "Notas fiscais" });
	await expect(rowsOf(notes)).toContainText("Emitida em 15/03/2027");
	await notes.getByRole("button", { name: /^Excluir nota/ }).click();
	const question = page.getByRole("dialog", { name: "Excluir nota fiscal?" });
	await question.getByRole("button", { name: "Excluir", exact: true }).click();
	await expect(question).toBeHidden();

	await openInvoices(page, SLUG);
	await expect(pendingRow(page, payer)).toContainText("R$ 900,00");
});
