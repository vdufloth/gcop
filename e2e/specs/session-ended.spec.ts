import { MAIN_USER, OTHER_USER, SUITE_PASSWORD } from "../support/accounts.ts";
import {
	createAppointment,
	fillAppointment,
	openNewAppointment,
	pickNewPatient,
} from "../support/appointment-screens.ts";
import { expect, signIn, test } from "../support/fixtures.ts";
import { planFollowUp } from "../support/follow-up-screen.ts";
import {
	expectDraftSaved,
	reviewFrom,
	startForm,
} from "../support/health-form-screen.ts";
import { pngFile } from "../support/logo-files.ts";
import {
	openPatients,
	patientDialog,
	patientLinks,
	registerPatient,
	searchPatients,
	startPatient,
} from "../support/patient-screen.ts";
import { openRegistration } from "../support/registration-screen.ts";
import {
	accountMenu,
	expectRefused,
	figureOf,
	openScreen,
	uniqueName,
} from "../support/screen.ts";
import {
	discardDialog,
	endSession,
	keepEditing,
	signInAgain,
	signInDialog,
} from "../support/session-screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";
import { activeSwitch, addPartner, openSettings } from "../support/settings-screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The session ends while a screen is in use: saving asks to sign in again over
 * it and goes on, and nothing typed is lost. Every test has a session of its
 * own, which ends when its cookies go away.
 */

test.use({ storageState: SIGNED_OUT });

const SLUG = WORKSHOPS.session.slug;
const REFUSED_SIGN_IN = /HTTP 401: POST .*\/api\/auth\/sign-in\/email/;

test.beforeEach(async ({ page }) => signIn(page, MAIN_USER));

test("a dialog keeps what was typed and saves after signing in again @phone @webkit", async ({
	page,
	isPhone,
	expectProblem,
}, testInfo) => {
	expectProblem(REFUSED_SIGN_IN);
	const name = uniqueName(testInfo, "Paciente Sessão");
	await openPatients(page, SLUG);
	const form = await startPatient(page, { name, notes: "Digitado antes." });
	await endSession(page);
	await form.getByRole("button", { name: "Cadastrar" }).click();

	const dialog = signInDialog(page);
	await expect(dialog).toBeVisible();
	expect(new URL(page.url()).pathname).toBe(`/${SLUG}/pacientes`);
	// A phone's keyboard would cover the dialog before it is read.
	if (!isPhone) await expect(dialog.getByLabel("Senha")).toBeFocused();
	await dialog.getByRole("button", { name: "Entrar" }).click();
	await expectRefused(dialog.getByLabel("Senha"), "Informe a senha.");
	await dialog.getByLabel("Senha").fill("senha-errada-123");
	await dialog.getByRole("button", { name: "Entrar" }).click();
	await expect(dialog.getByRole("alert")).toHaveText("E-mail ou senha incorretos.");

	await signInAgain(page);
	await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
	await openPatients(page, SLUG);
	await searchPatients(page, name);
	await patientLinks(page, name).click();
	await expect(figureOf(page, "Observações")).toHaveText("Digitado antes.");
});

test("a page form keeps what was typed and saves once after signing in again @webkit", async ({
	page,
}, testInfo) => {
	const patient = uniqueName(testInfo, "Paciente Sessão");
	await openNewAppointment(page, SLUG);
	await pickNewPatient(page, patient);
	await fillAppointment(page, { amount: "123,45" });
	await endSession(page);
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await signInAgain(page);
	await expect(page.getByText("Atendimento criado.")).toBeVisible();
	await expect(figureOf(page, "Valor")).toHaveText("R$ 123,45");
});

test("the registration saves over the same version after signing in again", async ({
	page,
}, testInfo) => {
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	await openRegistration(page);
	await page.getByLabel("Cidade").fill("Cidade Teste");
	await endSession(page);
	await page.getByRole("button", { name: "Salvar" }).click();
	await signInAgain(page);
	await expect(page.getByText("Paciente salvo.")).toBeVisible();
	await expect(page.getByText(/Cidade Teste/)).toBeVisible();
});

test("a clinical note is saved after signing in again @phone", async ({
	page,
}, testInfo) => {
	await createAppointment(page, SLUG, uniqueName(testInfo, "Paciente Sessão"), {
		amount: "80",
	});
	const note = page.getByRole("region", { name: "Anotação clínica" });
	await note.getByRole("textbox").fill("Texto da anotação.");
	await endSession(page);
	await note.getByRole("button", { name: "Salvar anotação" }).click();
	await expect(signInDialog(page)).toBeVisible();
	await signInAgain(page);
	await expect(page.getByText("Anotação salva.")).toBeVisible();
	await expect(note.getByRole("textbox")).toHaveCount(0);
	await expect(note).toContainText("Texto da anotação.");
});

test("a health form being filled in goes on saving after signing in again", async ({
	page,
}, testInfo) => {
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	await startForm(page);
	await endSession(page);
	const reason = page.getByLabel("Motivo da consulta");
	await reason.fill("Dor");
	// Giving up keeps the text, and typing on does not ask again.
	await keepEditing(page);
	const alert = page.getByRole("alert").filter({ hasText: "Sua sessão terminou" });
	await expect(alert).toBeVisible();
	await reason.fill("Dor de dente");
	await alert.getByRole("button", { name: "Tentar de novo" }).click();
	await signInAgain(page);
	await expectDraftSaved(page);
	await page.reload();
	await expect(reason).toHaveValue("Dor de dente");
});

test("leaving a health form given up on asks only once", async ({ page }, testInfo) => {
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	await startForm(page);
	const asked: string[] = [];
	page.on("dialog", (question) => {
		asked.push(question.message());
		return question.dismiss();
	});
	await endSession(page);
	await page.getByLabel("Motivo da consulta").fill("Dor");
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	await signInDialog(page).getByRole("button", { name: "Cancelar" }).click();
	await discardDialog(page).getByRole("button", { name: "Descartar" }).click();
	await page.waitForURL(/\/login\?redirect=/);
	expect(asked).toEqual([]);
});

test("a one-tap change goes through after signing in again", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Parceira Sessão");
	await openSettings(page, SLUG, "Parceiros");
	await addPartner(page, name, "40");
	await endSession(page);
	await activeSwitch(page, name).click();
	await signInAgain(page);
	await expect(page.getByText("Parceiro desativado.")).toBeVisible();
	await expect(activeSwitch(page, name)).not.toBeChecked();
});

test("“Desfazer” goes through after signing in again", async ({ page }, testInfo) => {
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	await planFollowUp(page, { dueDate: "2027-03-20" });
	await page.getByRole("button", { name: "Agendado" }).click();
	await expect(page.getByText("Retorno marcado como “Agendado”.")).toBeVisible();
	await endSession(page);
	await page.getByRole("button", { name: "Desfazer" }).click();
	await signInAgain(page);
	await expect(
		page.getByText("Desfeito: retorno de volta a “Não agendado”."),
	).toBeVisible();
});

test("what ending a recurring expense deletes is counted after signing in again", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Despesa Sessão");
	await openScreen(page, `/${SLUG}/despesas`, "Despesas");
	await page.getByRole("button", { name: "Nova despesa" }).click();
	const form = page.getByRole("dialog", { name: "Nova despesa" });
	await form.getByLabel("Descrição", { exact: true }).fill(name);
	await form.getByLabel("Categoria", { exact: true }).selectOption("Energia e água");
	await form.getByLabel("Valor", { exact: true }).fill("80,00");
	await form.getByLabel("Repete todo mês").check();
	await form.getByRole("button", { name: "Salvar", exact: true }).click();
	await expect(form).toBeHidden();

	await page.getByRole("button", { name: `Editar ${name}` }).click();
	await endSession(page);
	await page.getByRole("button", { name: "Encerrar recorrência…" }).click();
	await signInAgain(page);
	const end = page.getByRole("dialog", { name: `Encerrar “${name}”` });
	await expect(end).toContainText("21 despesas a pagar serão excluídas.");
});

test("the logo is sent after signing in again", async ({ page }) => {
	await openSettings(page, SLUG);
	await page.getByLabel("Arquivo do logo").setInputFiles({
		name: "logo.png",
		mimeType: "image/png",
		buffer: pngFile(300, 120),
	});
	const save = page.getByRole("button", { name: "Salvar logo" });
	await expect(save).toBeVisible();
	await endSession(page);
	await save.click();
	// Giving up keeps the picked image, with the way to try again.
	await keepEditing(page);
	await expect(page.getByRole("figure", { name: /^Prévia/ })).toBeVisible();
	await save.click();
	await signInAgain(page);
	await expect(page.getByText("Logo salvo.")).toBeVisible();
	await expect(page.getByRole("button", { name: "Trocar imagem" })).toBeVisible();
});

test("a health form is completed after signing in again", async ({
	page,
}, testInfo) => {
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	await startForm(page);
	await reviewFrom(page, "Consulta");
	await page.getByLabel("Preenchida por").fill("Pai Teste");
	await page.getByLabel("Parentesco").selectOption("Pai");
	await page.waitForResponse((response) => response.request().method() === "POST");
	await expectDraftSaved(page);
	await endSession(page);
	await page.getByRole("button", { name: "Concluir ficha" }).click();
	await signInAgain(page);
	await expect(
		page.getByRole("heading", { name: "Ficha de 15/03/2027", level: 1 }),
	).toBeVisible();
});

test("a draft whose save got lost is read again after signing in", async ({
	page,
	context,
	expectProblem,
}, testInfo) => {
	expectProblem(/net::ERR_FAILED/);
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	await startForm(page);
	const reason = page.getByLabel("Motivo da consulta");
	let sent = 0;
	await page.route("**/_serverFn/**", async (route) => {
		if (route.request().method() !== "POST") return route.fallback();
		sent += 1;
		// Saved, but the answer never arrives.
		const answer = await route.fetch();
		if (sent === 1) return route.abort("failed");
		// The conflict with that very save; the session ends right after it.
		if (sent === 2) await context.clearCookies();
		return route.fulfill({ response: answer });
	});
	await reason.fill("Dor");
	const alert = page.getByRole("alert");
	await expect(alert).toContainText("Não foi possível salvar.");
	await alert.getByRole("button", { name: "Tentar de novo" }).click();
	await signInAgain(page);
	await expectDraftSaved(page);
	await page.unrouteAll();
	await page.reload();
	await expect(reason).toHaveValue("Dor");
});

test("another account neither sees nor saves what was on the screen", async ({
	page,
	openBrowser,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Alheio");
	await openPatients(page, SLUG);
	const form = await startPatient(page, { name });
	await endSession(page);
	await form.getByRole("button", { name: "Cadastrar" }).click();
	const dialog = signInDialog(page);
	await dialog.getByLabel("E-mail").fill(OTHER_USER.email);
	await dialog.getByLabel("Senha").fill(SUITE_PASSWORD);
	await dialog.getByRole("button", { name: "Entrar" }).click();

	// Their own clinic, by the usual way in.
	await page.waitForURL(/\/outra$/);
	await expect(accountMenu(page)).toBeVisible();
	await expect(page.getByText(name)).toHaveCount(0);
	const owner = await openBrowser({ storageState: SIGNED_OUT });
	await signIn(owner, MAIN_USER);
	await openScreen(owner, `/${SLUG}/pacientes`, "Pacientes");
	await expect(owner.getByText(name)).toHaveCount(0);
});

test("giving up asks before losing what was typed, and then goes to the login @phone", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Desistência");
	await openPatients(page, SLUG);
	const form = await startPatient(page, { name });
	await endSession(page);
	const save = form.getByRole("button", { name: "Cadastrar" });
	await save.click();
	await keepEditing(page);

	// Back in the form, ready to try again.
	await expect(patientDialog(page).getByRole("alert")).toHaveText(
		"Sua sessão terminou. Entre de novo para salvar.",
	);
	await expect(form.getByLabel("Nome", { exact: true })).toHaveValue(name);
	await save.click();
	await expect(signInDialog(page)).toBeVisible();
	await page.keyboard.press("Escape");
	await discardDialog(page).getByRole("button", { name: "Descartar" }).click();
	await page.waitForURL(/\/login\?redirect=/);
	await expect(
		page.getByRole("heading", { name: WORKSHOPS.session.name }),
	).toBeVisible();
});

test("with nothing typed, giving up goes straight to the login", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Parceira Sessão");
	await openSettings(page, SLUG, "Parceiros");
	await addPartner(page, name, "40");
	await endSession(page);
	await activeSwitch(page, name).click();
	await signInDialog(page).getByRole("button", { name: "Fechar" }).click();
	await page.waitForURL(/\/login\?redirect=/);
});

test("the mouse over a link does not take the person off a form; following it does", async ({
	page,
}) => {
	await openNewAppointment(page, SLUG);
	await fillAppointment(page, { amount: "50" });
	await endSession(page);
	const link = page.getByRole("link", { name: "Cancelar" });
	const preloaded = page.waitForResponse((response) =>
		response.url().includes("/_serverFn/"),
	);
	await link.hover();
	await preloaded;
	await expect(page.getByLabel("Valor", { exact: true })).toHaveValue("50");
	expect(new URL(page.url()).pathname).toBe(`/${SLUG}/atendimentos/novo`);
	page.once("dialog", (question) => question.accept());
	await link.click();
	await page.waitForURL(
		/\/login\?redirect=%2Foficina-sessao%2Fatendimentos&ended=true$/,
	);
});

test("nor does the mouse over a screen that is read by POST", async ({
	page,
}, testInfo) => {
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	await openRegistration(page);
	await page.getByLabel("Cidade").fill("Cidade Teste");
	await endSession(page);
	// The list of patients: its search never puts a name in an address.
	const link = page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Pacientes" })
		.first();
	const preloaded = page.waitForResponse((response) =>
		response.url().includes("/_serverFn/"),
	);
	await link.hover();
	await preloaded;
	await expect(page.getByLabel("Cidade")).toHaveValue("Cidade Teste");
	await expect(signInDialog(page)).toHaveCount(0);
	page.once("dialog", (question) => question.accept());
	await link.click();
	await page.waitForURL(/\/login\?redirect=%2Foficina-sessao%2Fpacientes&ended=true$/);
});

test("after signing in, the address comes back whole: category, basis, view and day", async ({
	page,
}, testInfo) => {
	await registerPatient(page, SLUG, { name: uniqueName(testInfo, "Paciente Sessão") });
	const patient = new URL(page.url()).pathname;
	const id = "01990000-0000-7000-8000-000000000000";
	for (const address of [
		`/${SLUG}/despesas?month=2027-03&basis=cash&category=${id}`,
		`/${SLUG}/fluxo-de-caixa?year=2027&view=all`,
		`${patient}?tab=odontograma&dia=2027-03-10`,
	]) {
		await endSession(page);
		await page.goto(address);
		await page.getByLabel("E-mail").fill(MAIN_USER.email);
		await page.getByLabel("Senha").fill(SUITE_PASSWORD);
		await page.getByRole("button", { name: "Entrar" }).click();
		await expect(accountMenu(page)).toBeVisible();
		const back = new URL(page.url());
		for (const [key, value] of new URL(address, back).searchParams) {
			expect(back.searchParams.get(key), key).toBe(value);
		}
	}
});

test("the clinic's settings are saved after signing in again, with nothing asked", async ({
	page,
}) => {
	const asked: string[] = [];
	page.on("dialog", async (question) => {
		asked.push(question.message());
		await question.dismiss();
	});
	await openSettings(page, SLUG);
	// The same number, typed again: other tests share the clinic.
	const days = page.getByLabel("Antecedência do alerta de retorno (dias)");
	const kept = await days.inputValue();
	await days.fill("");
	await days.fill(kept);
	await endSession(page);
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await signInAgain(page);
	await expect(page.getByText("Configurações salvas.")).toBeVisible();
	await expect(days).toHaveValue(kept);
	expect(asked).toEqual([]);
});
