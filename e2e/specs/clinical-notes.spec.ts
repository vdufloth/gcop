import type { Page, TestInfo } from "@playwright/test";
import { createAppointment } from "../support/appointment-screens.ts";
import { axeViolations } from "../support/axe.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	completeForm,
	openPatientTab,
	reviewFrom,
	startForm,
} from "../support/health-form-screen.ts";
import {
	openPatients,
	patientLinks,
	registerPatient,
	searchPatients,
} from "../support/patient-screen.ts";
import { NOTED_PATIENT } from "../support/patient-workshop-data.ts";
import { expectDanger, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Clinical notes, on the appointment and on the patient's "Histórico". Each test
 * registers its own patient in "oficina-pacientes"; only the complement one
 * adds to the seeded note of an earlier day. "Today" is 15/03/2027.
 */

const WORKSHOP = WORKSHOPS.patients.slug;
const FIELD = "O que foi feito, conduta e orientações";

const ownName = (testInfo: TestInfo) => uniqueName(testInfo, "Paciente Anotado");
const history = (page: Page) => page.getByRole("list", { name: "Histórico" });
const noteOf = (page: Page) => page.getByRole("region", { name: "Anotação clínica" });

async function newAppointment(page: Page, name: string): Promise<void> {
	await createAppointment(page, WORKSHOP, name, { date: "2027-03-12", amount: "200" });
}

async function writeOnAppointment(page: Page, text: string): Promise<void> {
	await noteOf(page).getByLabel(FIELD).fill(text);
	await noteOf(page).getByRole("button", { name: "Salvar anotação" }).click();
	await expect(page.getByText("Anotação salva.")).toBeVisible();
}

test("writes, corrects and deletes the note of an appointment on its day @phone", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await newAppointment(page, name);
	expect(await axeViolations(page)).toEqual([]);
	await writeOnAppointment(page, "Restauração do 75.\nBoa colaboração.");
	const note = noteOf(page);
	await expect(note).toContainText("Restauração do 75.");
	await expect(note).toContainText("Escrita em 15/03/2027 por");
	await expect(note.getByRole("heading", { name: "Anotação clínica" })).toBeFocused();
	// Still today: corrected in place, with nothing to complement.
	await expect(note.getByRole("button", { name: "Complementar" })).toHaveCount(0);
	await note.getByRole("button", { name: "Editar anotação" }).click();
	const dialog = page.getByRole("dialog", { name: "Editar anotação" });
	await dialog.getByLabel(FIELD).fill("Restauração do 65.");
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expect(dialog).toBeHidden();
	await expect(note).toContainText("Restauração do 65.");

	// The appointment stays while it has a note.
	await page.getByRole("button", { name: "Excluir", exact: true }).click();
	const blocked = page.getByRole("dialog", {
		name: "Este atendimento não pode ser excluído",
	});
	await expect(blocked).toContainText("Exclua a anotação antes");
	await blocked.getByRole("button", { name: "Fechar" }).click();

	// On the patient, the appointment shows once, with the note.
	await page.getByRole("link", { name }).click();
	await openPatientTab(page, "Histórico");
	const rows = history(page).locator(":scope > li");
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText("12/03/2027");
	await expect(rows).toContainText("Restauração do 65.");
	expect(await axeViolations(page)).toEqual([]);
	await rows.getByRole("button", { name: "Excluir anotação" }).click();
	const question = page.getByRole("dialog", { name: "Excluir anotação?" });
	await expect(question).toContainText("De 12/03/2027: “Restauração do 65.”");
	const confirm = question.getByRole("button", { name: "Excluir" });
	await expectDanger(confirm);
	await confirm.click();
	await expect(rows).toContainText("Sem anotação clínica.");
	// The button went with the note: the focus stays in the history.
	await expect(page.getByRole("heading", { name: "Histórico" })).toBeFocused();
});

test("leaving the appointment with a note typed and not saved asks first", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await newAppointment(page, name);
	const field = noteOf(page).getByLabel(FIELD);
	await field.fill("Ainda não salva");
	page.once("dialog", (dialog) => dialog.dismiss());
	await page.getByRole("link", { name }).click();
	await expect(field).toHaveValue("Ainda não salva");
	page.once("dialog", (dialog) => dialog.accept());
	await page.getByRole("link", { name }).click();
	await expect(page.getByRole("tab", { name: "Resumo" })).toBeVisible();
});

test("the history joins notes, forms and appointments, and filters them @phone", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await newAppointment(page, name);
	await page.getByRole("link", { name }).click();
	await startForm(page);
	await reviewFrom(page, "Consulta");
	await completeForm(page);
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	await openPatientTab(page, "Histórico");
	await page.getByRole("button", { name: "Nova anotação" }).click();
	const dialog = page.getByRole("dialog", { name: "Nova anotação" });
	await dialog.getByLabel("Data").fill("2027-03-14");
	await dialog.getByLabel(FIELD).fill("Mãe ligou: sem dor.");
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expect(dialog).toBeHidden();

	const titles = history(page).getByRole("heading");
	await expect(titles).toHaveText([
		"Ficha de saúde concluída",
		"Sem atendimento registrado",
		"Atendimento sem procedimento",
	]);
	const filters = page.getByRole("group", { name: "Mostrar no histórico" });
	await filters.getByRole("button", { name: "Anotações" }).click();
	await expect(titles).toHaveText(["Sem atendimento registrado"]);
	await filters.getByRole("button", { name: "Retornos" }).click();
	await expect(page.getByText("Nada deste tipo.")).toBeVisible();
	await filters.getByRole("button", { name: "Tudo" }).click();
	await expect(titles).toHaveCount(3);
});

test("a note of an earlier day is locked and takes a complement", async ({
	page,
}, testInfo) => {
	const complement = uniqueName(testInfo, "Complemento");
	await openPatients(page, WORKSHOP);
	await searchPatients(page, NOTED_PATIENT.name);
	await patientLinks(page, NOTED_PATIENT.name).click();
	await openPatientTab(page, "Histórico");
	const row = history(page).locator(":scope > li");
	await expect(row).toContainText(NOTED_PATIENT.text);
	await expect(row.getByRole("button", { name: "Editar anotação" })).toHaveCount(0);
	await row.getByRole("button", { name: "Complementar" }).click();
	const dialog = page.getByRole("dialog", { name: "Complementar anotação" });
	await dialog.getByLabel("Complemento").fill(complement);
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expect(dialog).toBeHidden();
	await expect(row).toContainText(NOTED_PATIENT.text);
	const added = row.getByRole("listitem").filter({ hasText: complement });
	await expect(added).toContainText("Complemento em 15/03/2027");
	await expect(added.getByRole("button", { name: "Editar complemento" })).toBeVisible();
});

test("a save whose answer was lost keeps what was typed since", async ({
	page,
	expectProblem,
}, testInfo) => {
	await newAppointment(page, ownName(testInfo));
	expectProblem(/net::ERR_FAILED/);
	// The server writes the note, and the page never hears about it.
	let lost = false;
	await page.route("**/_serverFn/**", async (route) => {
		if (lost || route.request().method() !== "POST") return route.fallback();
		lost = true;
		await route.fetch();
		await route.abort("failed");
	});
	const note = noteOf(page);
	await note.getByLabel(FIELD).fill("Primeira versão.");
	await note.getByRole("button", { name: "Salvar anotação" }).click();
	await expect(note.getByRole("alert")).toContainText("Não foi possível salvar");
	await expect(note.getByLabel(FIELD)).toBeFocused();
	await writeOnAppointment(page, "Primeira versão. E mais.");
	await expect(note).toContainText("Primeira versão. E mais.");
});

test("a note saved elsewhere does not take away what is being typed", async ({
	page,
	context,
}, testInfo) => {
	await newAppointment(page, ownName(testInfo));
	const other = await context.newPage();
	await other.goto(page.url());
	await noteOf(page).getByLabel(FIELD).fill("Digitada aqui.");
	await writeOnAppointment(other, "Salva na outra tela.");
	await other.close();
	const note = noteOf(page);
	await note.getByRole("button", { name: "Salvar anotação" }).click();
	await expect(note).toContainText("Salva na outra tela.");
	await expect(note.getByRole("alert")).toContainText("o seu texto não foi salvo");
	await expect(note.getByLabel(FIELD)).toHaveValue("Digitada aqui.");
	await note.getByRole("button", { name: "Descartar meu texto" }).click();
	await expect(note.getByLabel(FIELD)).toHaveCount(0);
	await expect(note).toContainText("Salva na outra tela.");
});

test("going back with a note typed in the dialog asks first", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await openPatientTab(page, "Histórico");
	await page.getByRole("button", { name: "Nova anotação" }).click();
	const dialog = page.getByRole("dialog", { name: "Nova anotação" });
	await dialog.getByLabel(FIELD).fill("Ainda não salva");
	const asked = page.waitForEvent("dialog").then((question) => question.dismiss());
	await page.evaluate(() => window.history.back());
	await asked;
	await expect(dialog.getByLabel(FIELD)).toHaveValue("Ainda não salva");
	await dialog.getByRole("button", { name: "Cancelar" }).click();
});

test("an appointment still to come has no field for the note", async ({
	page,
}, testInfo) => {
	const fields = { date: "2027-03-20", amount: "200" };
	await createAppointment(page, WORKSHOP, ownName(testInfo), fields);
	await expect(noteOf(page)).toContainText("ainda não aconteceu");
	await expect(noteOf(page).getByLabel(FIELD)).toHaveCount(0);
});

test("a long note is short on the history and whole on its appointment @phone", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await newAppointment(page, name);
	const text = Array.from({ length: 60 }, (_, line) => `Linha ${line + 1}.`).join("\n");
	await writeOnAppointment(page, text);
	await expect(noteOf(page).getByRole("button", { name: /^Ver mais/ })).toHaveCount(0);
	await page.getByRole("link", { name }).click();
	await openPatientTab(page, "Histórico");
	const note = history(page).getByText("Linha 60.");
	const heightOf = async () => (await note.boundingBox())?.height ?? 0;
	const short = await heightOf();
	const more = history(page).getByRole("button", { name: /^Ver mais: anotação/ });
	await more.focus();
	await page.keyboard.press("Enter");
	expect(await heightOf()).toBeGreaterThan(short * 2);
	await expect(history(page).getByRole("button", { name: /^Ver menos/ })).toBeFocused();
	await page.keyboard.press("Enter");
	expect(await heightOf()).toBe(short);
	// The same button, still there and in sight, though the page got much shorter.
	await expect(more).toBeFocused();
	await expect(more).toBeInViewport({ ratio: 1 });
});
