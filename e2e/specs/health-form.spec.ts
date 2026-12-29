import type { TestInfo } from "@playwright/test";
import { axeViolations } from "../support/axe.ts";
import { expect, test } from "../support/fixtures.ts";
import {
	answer,
	completeForm,
	expectDraftSaved,
	expectSection,
	FORM_SECTIONS,
	question,
	reviewFrom,
	reviewSection,
	startForm,
} from "../support/health-form-screen.ts";
import { registerPatient } from "../support/patient-screen.ts";
import { readPdfText } from "../support/pdf-text.ts";
import { expectRefused, figureOf, uniqueName } from "../support/screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * The health form of a patient: filled in as a draft, completed (locked),
 * printed, filed and updated. Each test registers its own patient in
 * "oficina-pacientes". "Today" is 15/03/2027.
 */

const WORKSHOP = WORKSHOPS.patients.slug;
const DRUG_ALLERGY = "4. É alérgico";
const CONDITIONS = "1. Já teve ou tem";
const CONTAGIOUS = "9. Tem doença contagiosa";
const LONG_ANSWER = "Observação inventada bem longa. ".repeat(15).trim();

function ownName(testInfo: TestInfo): string {
	return uniqueName(testInfo, "Paciente Ficha");
}

test("fills in, completes and files a form; its alerts show on the patient @phone", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name, birthDate: "2020-05-17" });
	await startForm(page);
	await expect(page).toHaveTitle(
		`Preencher ficha de saúde · ${WORKSHOPS.patients.name} · GCOP`,
	);
	await page.getByLabel("Motivo da consulta").fill("Revisão");
	await reviewSection(page, "Saúde geral");
	await answer(page, CONDITIONS, "Asma");
	// "Qual?" is asked only with "Sim".
	await expect(page.getByLabel("A quê?")).toHaveCount(0);
	await answer(page, DRUG_ALLERGY, "Sim");
	await page.getByLabel("A quê?").fill("Amoxicilina");
	expect(await axeViolations(page)).toEqual([]);
	await reviewFrom(page, "Saúde geral");
	await expect(page.getByText("Todas as seções foram conferidas.")).toBeVisible();
	await completeForm(page);

	// The page of the form: read only, with what was answered.
	await expect(
		page.getByRole("heading", { name: "Ficha de 15/03/2027" }),
	).toBeVisible();
	await expect(figureOf(page, "Motivo da consulta")).toHaveText("Revisão");
	await expect(
		figureOf(page, "É alérgico ou já teve reação anormal com algum remédio?"),
	).toHaveText("Sim · Amoxicilina");
	await expect(figureOf(page, "Usa fio dental?")).toHaveText("Não respondido");
	// Who answered, with the documents; the paper has them beside the signature.
	const respondent = page
		.getByRole("heading", { name: "Respondida por" })
		.locator("xpath=..");
	await expect(respondent).toContainText("12.345.678-9");
	await expect(respondent).toContainText("529.982.247-25");
	await expect(page.getByText(/Concluída às 12:\d\d/)).toBeVisible();

	expect(await axeViolations(page)).toEqual([]);

	await page.getByRole("button", { name: "Marcar como arquivada" }).click();
	await expect(page.getByText("Ficha marcada como arquivada.")).toBeVisible();
	await expect(page.getByText(/arquivada em 15\/03\/2027/)).toBeVisible();

	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	const alerts = page.getByRole("region", { name: "Alertas de saúde" });
	await expect(alerts.getByRole("listitem")).toHaveText([
		"Alergia: Amoxicilina",
		"Asma",
	]);
	await expect(alerts).toContainText("da ficha de 15/03/2027");
	const item = page.getByRole("listitem").filter({ hasText: "Ficha de 15/03/2027" });
	await expect(item).toContainText("Respondida por Mãe Teste (mãe)");
	await expect(item).not.toContainText("Falta arquivar");
});

test("“back” from a completed form leads to the patient, not to the draft @phone", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name });
	await startForm(page);
	await reviewFrom(page, "Consulta");
	await completeForm(page);
	await page.goBack();
	await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
	expect(new URL(page.url()).pathname).toMatch(/\/pacientes\/[^/]+$/);
});

test("“Nenhuma” stands alone, and “Não” drops what was typed under “Sim”", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await reviewSection(page, "Saúde geral");
	const option = (label: string) =>
		question(page, CONDITIONS).getByRole("button", { name: label, exact: true });
	await option("Asma").click();
	await option("Anemia").click();
	await expect(option("Asma")).toHaveAttribute("aria-pressed", "true");
	await option("Nenhuma").click();
	await expect(option("Asma")).toHaveAttribute("aria-pressed", "false");
	await expect(option("Anemia")).toHaveAttribute("aria-pressed", "false");
	await answer(page, CONTAGIOUS, "Sim");
	await question(page, CONTAGIOUS).getByLabel("Qual?").fill("Engano");
	await answer(page, CONTAGIOUS, "Não");
	await expect(question(page, CONTAGIOUS).getByLabel("Qual?")).toHaveCount(0);
	await expectDraftSaved(page);
	await page.reload();
	await expectSection(page, "Saúde geral");
	await expect(option("Nenhuma")).toHaveAttribute("aria-pressed", "true");
	await answer(page, CONTAGIOUS, "Sim");
	await expect(question(page, CONTAGIOUS).getByLabel("Qual?")).toHaveValue("");
});

test("a draft goes on from where it stopped, saved even when leaving at once @phone", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await page.getByLabel("Quem recomendou nosso consultório?").fill("Uma amiga");
	// No wait: leaving sends what is pending.
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	const draft = page.getByRole("listitem").filter({ hasText: "Rascunho" });
	await expect(draft).toContainText("0 de 7 seções conferidas");
	// One draft at a time: nothing else can be started.
	await expect(page.getByRole("button", { name: /ficha$/ })).toHaveCount(0);
	await draft.getByRole("link", { name: "Continuar" }).click();
	await expect(page.getByLabel("Quem recomendou nosso consultório?")).toHaveValue(
		"Uma amiga",
	);
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	await draft.getByRole("button", { name: "Descartar" }).click();
	await page
		.getByRole("dialog", { name: "Descartar rascunho?" })
		.getByRole("button", { name: "Descartar" })
		.click();
	await expect(
		page.getByText("Nenhuma ficha de saúde para este paciente."),
	).toBeVisible();
	await expect(page.getByRole("heading", { name: "Fichas de saúde" })).toBeFocused();
});

test("is not completed with sections to go through or without who answered", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	const steps = page.getByRole("navigation", { name: "Seções da ficha" });
	await steps.getByRole("button", { name: "Responsável e conclusão" }).click();
	const left = page.getByRole("group", { name: /^Falta conferir/ });
	await expect(left.getByRole("button")).toHaveText([...FORM_SECTIONS]);
	const conclude = page.getByRole("button", { name: "Concluir ficha" });
	await conclude.click();
	await expectRefused(page.getByLabel("Preenchida por"), "Informe quem respondeu.");
	await expectRefused(page.getByLabel("Parentesco"), "Informe o parentesco.");
	await expect(page.getByLabel("Preenchida por")).toBeFocused();
	await page.getByLabel("Preenchida por").fill("Pai Teste");
	await page.getByLabel("Parentesco").selectOption("Pai");
	await page.getByLabel("CPF").fill("123");
	await conclude.click();
	await expectRefused(page.getByLabel("CPF"), "CPF inválido.");
	await expect(page.getByLabel("CPF")).toBeFocused();
	await page.getByLabel("CPF").fill("");
	await conclude.click();
	await expect(page.getByRole("alert")).toContainText(
		"Confira as seções que faltam, listadas acima.",
	);
	// Each one of them is the way to it.
	await left.getByRole("button", { name: "Saúde bucal" }).click();
	await expectSection(page, "Saúde bucal");
});

test("a wrong CPF left on another section still stops the form from being completed", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await reviewFrom(page, "Consulta");
	await page.getByLabel("Preenchida por").fill("Pai Teste");
	await page.getByLabel("Parentesco").selectOption("Pai");
	await page.getByLabel("CPF").fill("123");
	const steps = page.getByRole("navigation", { name: "Seções da ficha" });
	await steps.getByRole("button", { name: "Consulta" }).click();
	await expectSection(page, "Consulta");
	await steps.getByRole("button", { name: "Responsável e conclusão" }).click();
	await expect(page.getByLabel("CPF")).toHaveValue("123");
	await expect(page.getByLabel("CPF")).toHaveAttribute("aria-invalid", "true");
	await page.getByRole("button", { name: "Concluir ficha" }).click();
	await expectRefused(page.getByLabel("CPF"), "CPF inválido.");
	await expect(page.getByLabel("CPF")).toBeFocused();
	await completeForm(page);
	await expect(page.getByText("529.982.247-25").first()).toBeAttached();
});

test("the warning of a failed save leaves the way on free @phone-only", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/net::ERR_FAILED/);
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await page.route("**/_serverFn/**", (route) => route.abort());
	await page.getByLabel("Motivo da consulta").fill("Dor");
	const warning = page.getByRole("alert").getByRole("button");
	await expect(warning).toBeInViewport({ ratio: 1 });
	// Pressed where they are, without scrolling them out from under anything.
	const goOn = page.getByRole("button", { name: "Conferida, próxima seção" });
	await goOn.scrollIntoViewIfNeeded();
	await expect(goOn).toBeInViewport({ ratio: 1 });
	const apart = await Promise.all([warning, goOn].map((each) => each.boundingBox()));
	expect(apart[0]?.y).toBeLessThan((apart[1]?.y ?? 0) - 100);
	await goOn.click();
	await expectSection(page, "Saúde geral");
	await page.unrouteAll();
});

test("a completion that does not reach the server takes the focus to its message", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/net::ERR_FAILED/);
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await reviewFrom(page, "Consulta");
	await page.getByLabel("Preenchida por").fill("Pai Teste");
	await page.getByLabel("Parentesco").selectOption("Pai");
	// Left alone, the draft saves itself: the next request is the completion.
	await page.waitForResponse((response) => response.request().method() === "POST");
	await expectDraftSaved(page);
	await page.route("**/_serverFn/**", (route) => route.abort("failed"));
	await page.getByRole("button", { name: "Concluir ficha" }).click();
	const alert = page.getByRole("alert");
	await expect(alert).toHaveText("Não foi possível concluir. Tente de novo.");
	await expect(alert).toBeFocused();
	await page.unrouteAll();
	await completeForm(page);
});

test("an update brings the answers, marks what changed and lists it", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await reviewFrom(page, "Consulta");
	await page.getByLabel("Data da ficha").fill("2027-01-10");
	await completeForm(page);
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	await expect(
		page.getByText(
			/^Não respondido: alergia a remédio, .+ \(na ficha de 10\/01\/2027\)/,
		),
	).toBeVisible();

	await startForm(page, "Atualizar ficha");
	await expect(page.getByText(/com as respostas de 10\/01\/2027/)).toBeVisible();
	await reviewSection(page, "Saúde geral");
	await answer(page, CONDITIONS, "Diabetes");
	await expect(
		question(page, CONDITIONS).getByText("Mudou · antes: Não respondido"),
	).toBeVisible();
	await reviewFrom(page, "Saúde geral");
	await expect(page.getByLabel("Preenchida por")).toHaveValue("Mãe Teste");
	await completeForm(page);
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	const newest = page.getByRole("listitem").filter({ hasText: "Ficha de 15/03/2027" });
	await expect(newest).toContainText("O que mudou desde 10/01/2027");
	await expect(newest.getByRole("definition")).toHaveText([
		"Não respondido",
		"Diabetes",
	]);
	// Two of the same day are told apart only when they are.
	await expect(newest).not.toContainText("Concluída às");
	await expect(
		page.getByRole("region", { name: "Alertas de saúde" }).getByRole("listitem"),
	).toHaveText(["Diabetes"]);
});

test("a long alert is cut with the way to the form, and never on paper @phone", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await reviewSection(page, "Saúde geral");
	await answer(page, CONDITIONS, "Asma");
	await answer(page, CONDITIONS, "Outra");
	await question(page, CONDITIONS).getByLabel("Outra(s)").fill(LONG_ANSWER);
	await reviewFrom(page, "Saúde geral");
	await completeForm(page);
	// The form itself, and its paper, have the whole of it.
	await expect(page.getByText(`Doença: ${LONG_ANSWER}`)).toBeVisible();
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	const alerts = page.getByRole("region", { name: "Alertas de saúde" });
	await expect(alerts.getByRole("listitem")).toHaveCount(2);
	await expect(alerts.getByText("Asma", { exact: true })).toBeVisible();
	const long = alerts.getByText(`Doença: ${LONG_ANSWER}`);
	const heightOf = async () => (await long.boundingBox())?.height ?? 0;
	expect(await heightOf()).toBeLessThan(45);
	expect(await axeViolations(page)).toEqual([]);
	await page.emulateMedia({ media: "print" });
	expect(await heightOf()).toBeGreaterThan(60);
	await expect(alerts.getByRole("link")).toHaveCount(0);
	await page.emulateMedia({ media: "screen" });
	// Only the one that is cut leads to the form.
	await expect(alerts.getByRole("link")).toHaveCount(1);
	await alerts.getByRole("link", { name: /^ver ficha/ }).click();
	await expect(page.getByRole("heading", { name: /^Ficha de \d/ })).toBeVisible();
});

test("two forms of a same day are told apart by the time", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	for (const button of ["Preencher ficha", "Atualizar ficha"]) {
		await startForm(page, button);
		const next = page.getByRole("button", { name: "Conferida, próxima seção" });
		await expect(next).toBeVisible();
		await reviewFrom(page, "Consulta");
		await completeForm(page);
		await page.getByRole("link", { name: "Fichas de saúde" }).click();
	}
	await expect(page.getByText(/^Concluída às 12:\d\d$/)).toHaveCount(2);
	await page.getByRole("tab", { name: "Histórico" }).click();
	await expect(page.getByText(/^Concluída às 12:\d\d\. Respondida por/)).toHaveCount(2);
});

test("a draft changed in another tab is not overwritten", async ({
	page,
	context,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	// Gone back to: the first section to go through is another one.
	await reviewSection(page, "Saúde geral");
	await reviewSection(page, "Pré e pós-natal");
	await expectDraftSaved(page);
	const goBack = (tab: typeof page) =>
		tab
			.getByRole("navigation", { name: "Seções da ficha" })
			.getByRole("button", { name: "Consulta" })
			.click();
	await goBack(page);
	const otherTab = await context.newPage();
	await otherTab.goto(page.url());
	await goBack(otherTab);
	await otherTab.getByLabel("Motivo da consulta").fill("Da outra aba");
	await expectDraftSaved(otherTab);
	await page.getByLabel("Motivo da consulta").fill("Da aba antiga");
	const alert = page.getByRole("alert");
	await expect(alert).toContainText("Este registro foi alterado em outra tela.");
	page.once("dialog", (dialog) => dialog.accept());
	await alert.getByRole("button", { name: "Recarregar" }).click();
	// On the section it was, with what the other tab saved.
	await expect(page.getByLabel("Motivo da consulta")).toHaveValue("Da outra aba");
	await expectSection(page, "Consulta");
	await expectDraftSaved(page);
});

test("“Recarregar” stays on the section even when nobody changed sections", async ({
	page,
	context,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	const otherTab = await context.newPage();
	await otherTab.goto(page.url());
	// Gone through elsewhere: by itself the form would open on the next one.
	await otherTab.getByLabel("Motivo da consulta").fill("Da outra aba");
	await reviewSection(otherTab, "Saúde geral");
	await expectDraftSaved(otherTab);
	await page.getByLabel("Motivo da consulta").fill("Da aba antiga");
	page.once("dialog", (dialog) => dialog.accept());
	const alert = page.getByRole("alert");
	await alert.getByRole("button", { name: "Recarregar" }).click();
	await expect(page.getByLabel("Motivo da consulta")).toHaveValue("Da outra aba");
	await expectSection(page, "Consulta");
});

test("a date being typed does not stop the answers from being saved", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await reviewFrom(page, "Consulta");
	const date = page.getByLabel("Data da ficha");
	await date.fill("");
	await expect(page.getByText("Data inválida: use uma data até hoje.")).toBeVisible();
	await page
		.getByRole("navigation", { name: "Seções da ficha" })
		.getByRole("button", { name: "Consulta" })
		.click();
	await page.getByLabel("Motivo da consulta").fill("Dor");
	await expect(page.getByText("Salvo, menos data")).toBeVisible();
	await page.reload();
	await expect(date).toHaveValue("2027-03-15");
	await page
		.getByRole("navigation", { name: "Seções da ficha" })
		.getByRole("button", { name: "Consulta" })
		.click();
	await expect(page.getByLabel("Motivo da consulta")).toHaveValue("Dor");
});

test("a save that fails keeps the answer on screen and works on a new try", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/request failed: POST .*\/_serverFn\/.* net::ERR_FAILED/);
	expectProblem(/Failed to load resource/);
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await page.route("**/_serverFn/**", (route) => route.abort());
	await page.getByLabel("Motivo da consulta").fill("Dor");
	const alert = page.getByRole("alert");
	await expect(alert).toContainText("Não foi possível salvar.");
	await page.unroute("**/_serverFn/**");
	await alert.getByRole("button", { name: "Tentar de novo" }).click();
	await expectDraftSaved(page);
	await page.reload();
	await expect(page.getByLabel("Motivo da consulta")).toHaveValue("Dor");
});

test("opens on what the server has, on a device whose clock runs late", async ({
	page,
}, testInfo) => {
	await registerPatient(page, WORKSHOP, { name: ownName(testInfo) });
	await startForm(page);
	await page.addInitScript(() => {
		const now = Date.now;
		Date.now = () => now() - 5 * 60_000;
	});
	await page.reload();
	await page.getByLabel("Motivo da consulta").fill("Dor");
	await page.getByRole("link", { name: "Fichas de saúde" }).click();
	await page.getByRole("link", { name: "Continuar" }).click();
	await expect(page.getByLabel("Motivo da consulta")).toHaveValue("Dor");
	await page.getByLabel("Motivo da consulta").fill("Dor e revisão");
	await expectDraftSaved(page);
});

test("the paper has the clinic, every answer in full and the signature, on A4", async ({
	page,
}, testInfo) => {
	const name = ownName(testInfo);
	await registerPatient(page, WORKSHOP, { name, birthDate: "2020-05-17" });
	await startForm(page);
	await page.getByLabel("Motivo da consulta").fill(LONG_ANSWER);
	await reviewSection(page, "Saúde geral");
	await answer(page, CONDITIONS, "Problemas cardíacos");
	await reviewFrom(page, "Saúde geral");
	await completeForm(page);

	const pdf = await readPdfText(
		await page.pdf({ format: "A4", preferCSSPageSize: true }),
	);
	const dense = (text: string) => text.replace(/\s+/g, "");
	const printed = dense(pdf.pages.join(""));
	expect(pdf.pages.length).toBeLessThanOrEqual(2);
	expect(Math.round(pdf.size.width)).toBe(595);
	for (const text of [
		WORKSHOPS.patients.name,
		"Ficha de saúde",
		"Alertas",
		"Problemas cardíacos",
		name,
		"17/05/2020 (6 anos)",
		LONG_ANSWER,
		"Vai à escola?",
		"Não respondido",
		"Mãe Teste (mãe), RG 12.345.678-9, CPF 529.982.247-25",
		"Assinatura do responsável",
		`Página ${pdf.pages.length} de ${pdf.pages.length}`,
	]) {
		expect(printed, `the paper says "${text}"`).toContain(dense(text));
	}
	for (const text of ["Imprimir", "arquivada", "Atendimentos", "Sair"]) {
		expect(printed).not.toContain(text);
	}
	// The title names the saved file: never the patient.
	expect(pdf.title).toBe(`Ficha de saúde · ${WORKSHOPS.patients.name} · GCOP`);
});
