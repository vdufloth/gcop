import type { Page } from "@playwright/test";
import {
	fillAppointment,
	openNewAppointment,
	pickNewPatient,
	saveAppointmentForm,
} from "../support/appointment-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import { figureOf, uniqueName } from "../support/screen.ts";
import { openSettings, settingsRow, submitDialog } from "../support/settings-screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The usual price of a procedure: typed in Configurações, offered in the
 * appointment form while nobody typed an amount.
 */

const SLUG = WORKSHOPS.prices.slug;
const PRICE = "Preço padrão (opcional)";
const HINT = "Preço padrão do procedimento.";

const amount = (page: Page) => page.getByLabel("Valor", { exact: true });

/** Registers a procedure through the screen; without a price when it has none. */
async function addProcedure(page: Page, name: string, price?: string): Promise<void> {
	await openSettings(page, SLUG, "Procedimentos");
	await page.getByRole("button", { name: "Novo procedimento" }).click();
	await submitDialog(page, { Nome: name, ...(price ? { [PRICE]: price } : {}) });
	await expect(settingsRow(page, name)).toBeVisible();
	await expect(page.getByRole("dialog")).toBeHidden();
}

test("the price is registered, changed and removed in the settings @phone", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Selante");
	await addProcedure(page, name, "180,5");
	const row = settingsRow(page, name);
	await expect(row.getByText("R$ 180,50").filter({ visible: true })).toHaveCount(1);

	const edit = page.getByRole("button", { name: `Editar ${name}`, exact: true });
	const price = page.getByRole("dialog").getByLabel(PRICE);
	await edit.click();
	await expect(price).toHaveValue("180,50");
	// Zero is not a price: the message is at the field.
	await price.fill("0");
	await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
	await expect(price).toHaveAccessibleDescription(/maior que zero/);
	await price.fill("");
	await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
	await expect(page.getByRole("dialog")).toBeHidden();
	await expect(row).not.toContainText("R$");
});

test("choosing the procedure fills the amount only while nobody typed one @phone", async ({
	page,
}, testInfo) => {
	const cleaning = uniqueName(testInfo, "Profilaxia");
	const filling = uniqueName(testInfo, "Resina");
	const priceless = uniqueName(testInfo, "Avaliação");
	await addProcedure(page, cleaning, "180");
	await addProcedure(page, filling, "280");
	await addProcedure(page, priceless);
	const patient = uniqueName(testInfo, "Paciente Preço");
	await openNewAppointment(page, SLUG);
	await pickNewPatient(page, patient);

	await fillAppointment(page, { procedure: cleaning });
	await expect(amount(page)).toHaveValue("180,00");
	await expect(page.getByText(HINT)).toBeVisible();
	// Untouched, the price follows the procedure, and leaves with it.
	await fillAppointment(page, { procedure: filling });
	await expect(amount(page)).toHaveValue("280,00");
	await fillAppointment(page, { procedure: priceless });
	await expect(amount(page)).toHaveValue("");
	await expect(page.getByText(HINT)).toHaveCount(0);
	await fillAppointment(page, { procedure: cleaning });
	await expect(amount(page)).toHaveValue("180,00");

	// From the first key on, it is the person's.
	await fillAppointment(page, { amount: "150" });
	await expect(page.getByText(HINT)).toHaveCount(0);
	await fillAppointment(page, { procedure: filling });
	await expect(amount(page)).toHaveValue(/^150(,00)?$/);
	await saveAppointmentForm(page, patient);
	await expect(figureOf(page, "Valor")).toHaveText("R$ 150,00");

	// A saved amount stays, whatever the procedure becomes.
	await page.getByRole("link", { name: "Editar", exact: true }).click();
	await expect(page.getByRole("heading", { name: "Editar atendimento" })).toBeVisible();
	await fillAppointment(page, { procedure: cleaning });
	await expect(amount(page)).toHaveValue("150,00");
});

test("the price filled in answers “Informe o valor” and is what gets saved", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Extração");
	await addProcedure(page, name, "320");
	const patient = uniqueName(testInfo, "Paciente Salvo");
	await openNewAppointment(page, SLUG);
	await pickNewPatient(page, patient);
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(amount(page)).toHaveAttribute("aria-invalid", "true");
	await fillAppointment(page, { procedure: name });
	await expect(amount(page)).not.toHaveAttribute("aria-invalid", "true");
	await saveAppointmentForm(page, patient);
	await expect(figureOf(page, "Valor")).toHaveText("R$ 320,00");
});

test("“Valor recebido” turned off and on follows the amount again: what it shows is what is saved", async ({
	page,
}, testInfo) => {
	const cheap = uniqueName(testInfo, "Selante");
	const dear = uniqueName(testInfo, "Coroa");
	await addProcedure(page, cheap, "180");
	await addProcedure(page, dear, "280");
	const patient = uniqueName(testInfo, "Paciente Religado");
	await openNewAppointment(page, SLUG);
	await pickNewPatient(page, patient);
	await fillAppointment(page, { procedure: cheap });
	const receivedNow = page.getByRole("switch", { name: "Recebido agora" });
	const received = page.getByLabel("Valor recebido");
	await receivedNow.setChecked(true);
	await received.fill("100");
	// While it is on, what was typed stays, whatever the amount becomes.
	await fillAppointment(page, { procedure: dear });
	await expect(received).toHaveValue(/^100(,00)?$/);
	await fillAppointment(page, { procedure: cheap });

	await receivedNow.setChecked(false);
	await receivedNow.setChecked(true);
	await expect(received).toHaveValue("180,00");
	await fillAppointment(page, { procedure: dear });
	await expect(received).toHaveValue("280,00");
	await saveAppointmentForm(page, patient);
	await expect(figureOf(page, "Recebido")).toHaveText("R$ 280,00");
});
