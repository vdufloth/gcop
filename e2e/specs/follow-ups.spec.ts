import type { Locator, Page, TestInfo } from "@playwright/test";
import { expect, test } from "../support/fixtures.ts";
import { FOLLOW_UP_ORIGIN } from "../support/follow-up-data.ts";
import {
	type FollowUpFields,
	type FollowUpTabLabel,
	fillFollowUp,
	followUpDialog,
	openFollowUps,
	planFollowUp,
	rowsOf,
	saveFollowUp,
	showTab,
} from "../support/follow-up-screen.ts";
import {
	openPatients,
	patientDialog,
	patientLinks,
	registerPatient,
	searchPatients,
} from "../support/patient-screen.ts";
import { expectDanger, expectRefused, notices, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * Follow-ups that change: every test works in "oficina-retornos" on a patient
 * it registers itself, so tests, projects and repetitions never share a row.
 * Today is 15/03/2027 and the alert window is 15 days.
 */

const SLUG = WORKSHOPS.followUps.slug;
const OVERDUE = "2027-03-10";
const UPCOMING = "2027-03-20";
const CONFLICT =
	"Este registro foi alterado em outra tela. Recarregue para ver a versão atual.";
const NEEDS_DATE = "Informe a data para marcar o retorno como agendado.";

/** Registers a patient with one follow-up and opens its tab on the follow-up screen. */
async function ownFollowUp(
	page: Page,
	testInfo: TestInfo,
	tab: FollowUpTabLabel,
	fields: FollowUpFields,
): Promise<{ name: string; row: Locator }> {
	const name = uniqueName(testInfo, "Paciente Retorno");
	await registerPatient(page, SLUG, { name });
	await planFollowUp(page, fields);
	await openFollowUps(page, SLUG);
	await showTab(page, tab);
	const row = rowsOf(page, name);
	await expect(row).toHaveCount(1);
	return { name, row };
}

function toast(page: Page, text: string): Locator {
	return page.getByText(text, { exact: true }).last();
}

test("a new follow-up picks or registers the patient, and “Agendado” asks for the date @phone", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Retorno");
	await openFollowUps(page, SLUG);
	await page.getByRole("button", { name: "Novo retorno" }).click();
	const dialog = followUpDialog(page);
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(dialog.getByLabel("Paciente"), "Escolha o paciente.");
	await expect(dialog.getByLabel("Paciente")).toBeFocused();

	await dialog.getByLabel("Paciente").fill(name);
	await expect(dialog.getByText("Nenhum paciente encontrado.")).toBeVisible();
	await dialog.getByRole("button", { name: "Cadastrar novo paciente" }).click();
	// The registration starts from what was typed.
	const registration = patientDialog(page);
	await expect(registration.getByLabel("Nome", { exact: true })).toHaveValue(name);
	await registration.getByRole("button", { name: "Cadastrar" }).click();
	await expect(registration).toBeHidden();
	await expect(dialog.getByRole("button", { name: "Trocar" })).toBeFocused();

	await fillFollowUp(dialog, { status: "Agendado" });
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(dialog.getByLabel("Data prevista"), NEEDS_DATE);
	await expect(dialog.getByLabel("Data prevista")).toBeFocused();
	await fillFollowUp(dialog, { dueDate: UPCOMING, notes: "Confirmar na véspera." });
	await saveFollowUp(dialog);
	await expect(toast(page, "Retorno criado.")).toBeVisible();

	await showTab(page, "Próximos");
	const row = rowsOf(page, name);
	await expect(row).toContainText("Previsto para 20/03/2027 · em 5 dias");
	await expect(row).toContainText("Confirmar na véspera.");
	// Already booked: only the two ways of closing it are one tap away.
	await expect(row.getByRole("button", { name: "Agendado" })).toHaveCount(0);
	await expect(row.getByRole("button", { name: "Compareceu" })).toBeVisible();
});

test("one tap marks “Agendado” and “Desfazer” puts the status back", async ({
	page,
}, testInfo) => {
	const { row } = await ownFollowUp(page, testInfo, "Próximos", { dueDate: UPCOMING });
	await expect(row.getByText("Não agendado", { exact: true })).toBeVisible();
	await row.getByRole("button", { name: "Agendado" }).click();
	await expect(toast(page, "Retorno marcado como “Agendado”.")).toBeVisible();
	await expect(row.getByText("Não agendado", { exact: true })).toHaveCount(0);
	await expect(row.getByRole("button", { name: "Agendado" })).toHaveCount(0);

	await page.getByRole("button", { name: "Desfazer" }).click();
	await expect(
		toast(page, "Desfeito: retorno de volta a “Não agendado”."),
	).toBeVisible();
	await expect(row.getByText("Não agendado", { exact: true })).toBeVisible();
	await expect(row.getByRole("button", { name: "Agendado" })).toBeVisible();
	await expect(row).toBeFocused();
});

test("once a follow-up is edited or deleted, its “Desfazer” is gone", async ({
	page,
}, testInfo) => {
	const { name, row } = await ownFollowUp(page, testInfo, "Próximos", {
		dueDate: UPCOMING,
	});
	const undo = page.getByRole("button", { name: "Desfazer" });
	await row.getByRole("button", { name: "Agendado" }).click();
	await expect(undo).toBeVisible();
	await page.getByRole("button", { name: `Editar retorno de ${name}` }).click();
	const dialog = followUpDialog(page, "Editar retorno");
	await fillFollowUp(dialog, { status: "Não agendado", notes: "Remarcar." });
	await saveFollowUp(dialog);
	await expect(toast(page, "Retorno salvo.")).toBeVisible();
	await expect(undo).toHaveCount(0);

	await row.getByRole("button", { name: "Agendado" }).click();
	await expect(undo).toBeVisible();
	await page.getByRole("button", { name: `Excluir retorno de ${name}` }).click();
	await page
		.getByRole("dialog", { name: "Excluir retorno?" })
		.getByRole("button", { name: "Excluir" })
		.click();
	await expect(toast(page, "Retorno excluído.")).toBeVisible();
	await expect(undo).toHaveCount(0);
});

test("“Desfazer” that fails leaves the focus on the follow-up, and never takes it from a field", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/request failed: POST/);
	const { name, row } = await ownFollowUp(page, testInfo, "Próximos", {
		dueDate: UPCOMING,
	});
	const undo = page.getByRole("button", { name: "Desfazer" });
	await row.getByRole("button", { name: "Agendado" }).click();
	await page.route("**/_serverFn/**", (route) =>
		route.request().method() === "POST" ? route.abort("failed") : route.continue(),
	);
	await undo.focus();
	await page.keyboard.press("Enter");
	await expect(page.getByText("Não foi possível salvar. Tente de novo.")).toBeVisible();
	await expect(row).toBeFocused();
	await page.unroute("**/_serverFn/**");

	await page.getByRole("button", { name: `Editar retorno de ${name}` }).click();
	const dialog = followUpDialog(page, "Editar retorno");
	await fillFollowUp(dialog, { status: "Não agendado" });
	await saveFollowUp(dialog);
	await row.getByRole("button", { name: "Agendado" }).click();
	// A slow answer: meanwhile the person goes on to a dialog.
	await page.route("**/_serverFn/**", async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 1500));
		await route.continue();
	});
	await undo.click();
	await page.getByRole("button", { name: `Editar retorno de ${name}` }).click();
	await dialog.getByLabel("Observações").fill("Digitando");
	// Undone behind the dialog, where roles are hidden: read by text.
	const behind = page.locator("li").filter({ hasText: name });
	await expect(behind.getByText("Não agendado", { exact: true })).toHaveCount(1);
	// The focus would move two frames after the list changed.
	await page.waitForTimeout(300);
	await expect(dialog.getByLabel("Observações")).toBeFocused();
});

test("two tabs on the same follow-up: the second save is refused and can reload", async ({
	page,
	context,
}, testInfo) => {
	const { name, row } = await ownFollowUp(page, testInfo, "Próximos", {
		dueDate: UPCOMING,
	});
	const edit = { name: `Editar retorno de ${name}` };
	await page.getByRole("button", edit).click();
	const dialog = followUpDialog(page, "Editar retorno");

	const otherTab = await context.newPage();
	await openFollowUps(otherTab, SLUG);
	await showTab(otherTab, "Próximos");
	await otherTab.getByRole("button", edit).click();
	const otherDialog = followUpDialog(otherTab, "Editar retorno");
	await fillFollowUp(otherDialog, { notes: "Escrito na outra aba." });
	await saveFollowUp(otherDialog);
	await otherTab.close();

	await fillFollowUp(dialog, { notes: "Escrito na aba antiga." });
	await dialog.getByRole("button", { name: "Salvar" }).click();
	const refusal = dialog.getByRole("alert").filter({ hasText: CONFLICT });
	await refusal.getByRole("button", { name: "Recarregar" }).click();
	await expect(dialog).toBeHidden();
	await expect(row).toContainText("Escrito na outra aba.");
	await page.getByRole("button", edit).click();
	await fillFollowUp(dialog, { notes: "Escrito depois de recarregar." });
	await saveFollowUp(dialog);
	await expect(row).toContainText("Escrito depois de recarregar.");
});

test("“Agendado” on a follow-up without date asks for the day first", async ({
	page,
}, testInfo) => {
	const { name, row } = await ownFollowUp(page, testInfo, "Sem data", {});
	await expect(row).toContainText("Sem data prevista");
	await row.getByRole("button", { name: "Agendado" }).click();
	const dialog = followUpDialog(page, "Editar retorno");
	await expect(dialog).toContainText("Informe a data em que o retorno ficou agendado.");
	await expect(dialog.getByLabel("Situação")).toHaveValue("scheduled");
	await expect(dialog.getByRole("button", { name: "Sem data" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(dialog.getByLabel("Data prevista"), NEEDS_DATE);
	await expect(dialog.getByLabel("Data prevista")).toBeFocused();

	await dialog.getByRole("button", { name: "3 meses" }).click();
	await expect(dialog.getByLabel("Data prevista")).toHaveValue("2027-06-15");
	await saveFollowUp(dialog);
	await expect(toast(page, "Retorno salvo.")).toBeVisible();
	await expect(rowsOf(page, name)).toHaveCount(0);
	await showTab(page, "Mais adiante");
	await expect(rowsOf(page, name)).toContainText(
		"Previsto para 15/06/2027 · em 92 dias",
	);
	await expect(rowsOf(page, name).getByText("Agendado", { exact: true })).toBeVisible();
});

test("“Compareceu” offers the next follow-up six months ahead, with the 3, 4 and 6 month shortcuts", async ({
	page,
}, testInfo) => {
	const { name, row } = await ownFollowUp(page, testInfo, "Atrasados", {
		dueDate: OVERDUE,
	});
	await expect(row).toContainText("Previsto para 10/03/2027 · atrasado há 5 dias");
	await row.getByRole("button", { name: "Compareceu" }).click();
	const offer = followUpDialog(page, "Agendar o próximo retorno?");
	await expect(offer).toContainText(
		"O paciente compareceu. Escolha quando ele deve voltar.",
	);
	await expect(offer).toContainText("Os atalhos contam a partir de hoje (15/03/2027).");
	const dueDate = offer.getByLabel("Data prevista");
	await expect(dueDate).toHaveValue("2027-09-15");
	await expect(offer.getByRole("button", { name: "6 meses" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await offer.getByRole("button", { name: "3 meses" }).click();
	await expect(dueDate).toHaveValue("2027-06-15");
	await offer.getByRole("button", { name: "4 meses" }).click();
	await expect(dueDate).toHaveValue("2027-07-15");
	await saveFollowUp(offer);
	await expect(toast(page, "Próximo retorno criado.")).toBeVisible();

	await expect(rowsOf(page, name)).toHaveCount(0);
	await showTab(page, "Mais adiante");
	await expect(rowsOf(page, name)).toContainText("Previsto para 15/07/2027");
	await expect(
		rowsOf(page, name).getByText("Não agendado", { exact: true }),
	).toBeVisible();
	await showTab(page, "Concluídos");
	await expect(
		rowsOf(page, name).getByText("Compareceu", { exact: true }),
	).toBeVisible();
	// Closed: the day it was closed, instead of the one it was planned for.
	await expect(rowsOf(page, name)).toContainText("Compareceu em 15/03/2027");
	await expect(rowsOf(page, name)).not.toContainText("Previsto para");
});

test("“Agora não” plans nothing, and “Desfazer” reopens the follow-up", async ({
	page,
}, testInfo) => {
	const { name, row } = await ownFollowUp(page, testInfo, "Próximos", {
		dueDate: UPCOMING,
	});
	await row.getByRole("button", { name: "Compareceu" }).click();
	const offer = followUpDialog(page, "Agendar o próximo retorno?");
	// Its buttons are free: the notice waits for it to close.
	await expect(notices(page)).toHaveCount(0);
	await offer.getByRole("button", { name: "Agora não" }).click();
	await expect(offer).toBeHidden();
	await expect(rowsOf(page, name)).toHaveCount(0);

	await page.getByRole("button", { name: "Desfazer" }).click();
	await expect(
		toast(page, "Desfeito: retorno de volta a “Não agendado”."),
	).toBeVisible();
	await expect(row).toContainText("Previsto para 20/03/2027 · em 5 dias");
	// Undoing reopens it without offering a next visit again.
	await expect(offer).toBeHidden();
	await showTab(page, "Mais adiante");
	await expect(rowsOf(page, name)).toHaveCount(0);
	await showTab(page, "Concluídos");
	await expect(rowsOf(page, name)).toHaveCount(0);
});

test("“Desistiu” closes without an offer, and the edit dialog reopens it", async ({
	page,
}, testInfo) => {
	const { name, row } = await ownFollowUp(page, testInfo, "Próximos", {
		dueDate: UPCOMING,
	});
	await row.getByRole("button", { name: "Desistiu" }).click();
	await expect(toast(page, "Retorno marcado como “Desistiu”.")).toBeVisible();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(rowsOf(page, name)).toHaveCount(0);

	await showTab(page, "Concluídos");
	await expect(row.getByText("Desistiu", { exact: true })).toBeVisible();
	await expect(row).toContainText("Desistiu em 15/03/2027");
	await expect(row.getByRole("button", { name: "Compareceu" })).toHaveCount(0);
	await page.getByRole("button", { name: `Editar retorno de ${name}` }).click();
	const dialog = followUpDialog(page, "Editar retorno");
	await expect(dialog.getByText(name, { exact: true })).toBeVisible();
	await expect(dialog.getByLabel("Situação").getByRole("option")).toHaveText([
		"Não agendado",
		"Agendado",
		"Compareceu",
		"Desistiu",
	]);
	await fillFollowUp(dialog, { status: "Não agendado", notes: "Pediu para remarcar." });
	await saveFollowUp(dialog);
	await expect(toast(page, "Retorno salvo.")).toBeVisible();
	await expect(rowsOf(page, name)).toHaveCount(0);
	await showTab(page, "Próximos");
	await expect(row).toContainText("Pediu para remarcar.");
	await expect(row).toContainText("Previsto para 20/03/2027 · em 5 dias");
	await expect(row.getByRole("button", { name: "Desistiu" })).toBeVisible();
});

test("long notes are folded, and deleting asks first", async ({ page }, testInfo) => {
	const notes = `${"Observação inventada bem comprida para ver o corte. ".repeat(5)}Fim.`;
	const { name, row } = await ownFollowUp(page, testInfo, "Próximos", {
		dueDate: UPCOMING,
		notes,
	});
	const fold = row.getByRole("button", { name: "Ver tudo" });
	await expect(fold).toHaveAttribute("aria-expanded", "false");
	await fold.click();
	await expect(row.getByRole("button", { name: "Ver menos" })).toHaveAttribute(
		"aria-expanded",
		"true",
	);

	await page.getByRole("button", { name: `Excluir retorno de ${name}` }).click();
	const dialog = page.getByRole("dialog", { name: "Excluir retorno?" });
	await expect(dialog).toContainText(
		`${name} · Previsto para 20/03/2027 · em 5 dias. A exclusão não pode ser desfeita.`,
	);
	await dialog.getByRole("button", { name: "Cancelar" }).click();
	await expect(row).toHaveCount(1);
	const remove = page.getByRole("button", { name: `Excluir retorno de ${name}` });
	await expect(remove).toBeFocused();
	await remove.click();
	const confirm = dialog.getByRole("button", { name: "Excluir" });
	await expectDanger(confirm);
	await confirm.click();
	await expect(toast(page, "Retorno excluído.")).toBeVisible();
	await expect(row).toHaveCount(0);
	// The button that opened the dialog went with the row: focus goes to the page's title.
	await expect(page.getByRole("heading", { name: "Retornos", level: 1 })).toBeFocused();
});

test("an inactive patient keeps the follow-up, marked, and gets no offer of a next one", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Retorno");
	await registerPatient(page, SLUG, { name });
	await planFollowUp(page, { dueDate: UPCOMING });
	await page.getByRole("button", { name: "Desativar" }).click();
	await page
		.getByRole("dialog", { name: "Desativar paciente?" })
		.getByRole("button", { name: "Desativar" })
		.click();
	await expect(toast(page, "Paciente desativado.")).toBeVisible();

	await openFollowUps(page, SLUG);
	await showTab(page, "Próximos");
	const row = rowsOf(page, name);
	await expect(row.getByText("Inativo", { exact: true })).toBeVisible();
	await row.getByRole("button", { name: "Compareceu" }).click();
	await expect(toast(page, "Retorno marcado como “Compareceu”.")).toBeVisible();
	await expect(row).toHaveCount(0);
	await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a follow-up planned on the appointment counts the shortcuts from its date", async ({
	page,
}, testInfo) => {
	const notes = uniqueName(testInfo, "Retorno do atendimento");
	await openPatients(page, SLUG);
	await searchPatients(page, FOLLOW_UP_ORIGIN.patient);
	await patientLinks(page, FOLLOW_UP_ORIGIN.patient).click();
	// The appointment itself, not a follow-up planned from it ("Atendimento de
	// 10/03/2027"), which other runs of this test leave on the record.
	await page
		.getByRole("link", { name: /10\/03\/2027/ })
		.filter({ hasNotText: "Atendimento de" })
		.click();
	await page.getByRole("button", { name: "Agendar retorno" }).click();
	const dialog = followUpDialog(page);
	await expect(dialog).toContainText(
		`${FOLLOW_UP_ORIGIN.patient} · atendimento de 10/03/2027 · ${FOLLOW_UP_ORIGIN.procedure}`,
	);
	await expect(dialog).toContainText(
		"Os atalhos contam a partir do atendimento (10/03/2027).",
	);
	await expect(dialog.getByRole("searchbox")).toHaveCount(0);
	await dialog.getByRole("button", { name: "6 meses" }).click();
	await expect(dialog.getByLabel("Data prevista")).toHaveValue("2027-09-10");
	await fillFollowUp(dialog, { notes });
	await saveFollowUp(dialog);
	// The appointment lists the follow-ups planned from it.
	const onAppointment = page.getByRole("listitem").filter({ hasText: notes });
	await expect(onAppointment).toContainText("Previsto para 10/09/2027");

	await openFollowUps(page, SLUG);
	await showTab(page, "Mais adiante");
	const row = page.getByRole("listitem").filter({ hasText: notes });
	await expect(
		row.getByRole("link", { name: "Atendimento de 10/03/2027" }),
	).toBeVisible();
	await expect(row).toContainText(`· ${FOLLOW_UP_ORIGIN.procedure}`);
	await row
		.getByRole("button", { name: `Excluir retorno de ${FOLLOW_UP_ORIGIN.patient}` })
		.click();
	await page
		.getByRole("dialog", { name: "Excluir retorno?" })
		.getByRole("button", { name: "Excluir" })
		.click();
	await expect(row).toHaveCount(0);
});
