import type { Page, Route } from "@playwright/test";
import {
	fillAppointment,
	openNewAppointment,
	pickNewPatient,
} from "../support/appointment-screens.ts";
import { expect, test } from "../support/fixtures.ts";
import { openPatients, startPatient } from "../support/patient-screen.ts";
import { openRegistration } from "../support/registration-screen.ts";
import { expectRefused, openScreen, uniqueName } from "../support/screen.ts";
import { openSettings } from "../support/settings-screen.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * What a form says when it is not saved: every wrong field at once, under it
 * and in Portuguese, and the message of the last attempt while the next one is
 * on its way. And the frame of the app when the server fails.
 */

const SLUG = WORKSHOPS.formErrors.slug;
const FAILED = "Não foi possível salvar. Tente de novo.";

/** Makes the next change sent by the page fail, or wait, on its way. */
async function onNextPost(
	page: Page,
	act: (route: Route) => Promise<void>,
): Promise<void> {
	let done = false;
	await page.route("**/_serverFn/**", async (route) => {
		if (done || route.request().method() !== "POST") return route.fallback();
		done = true;
		await act(route);
	});
}

test("a dialog shows every wrong field at once and starts at the first @phone", async ({
	page,
}) => {
	await openScreen(page, `/${SLUG}/despesas`, "Despesas");
	await page.getByRole("button", { name: "Nova despesa" }).click();
	const dialog = page.getByRole("dialog", { name: "Nova despesa" });
	await dialog.getByLabel("Vencimento").fill("");
	await dialog.getByLabel("Já está paga").check();
	await dialog.getByLabel("Pago em").fill("2030-01-01");
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(dialog.getByLabel("Descrição"), "Informe a descrição.");
	await expectRefused(dialog.getByLabel("Categoria"), "Escolha a categoria.");
	await expectRefused(dialog.getByLabel("Valor"), "Informe o valor.");
	await expectRefused(dialog.getByLabel("Vencimento"), "Informe o vencimento.");
	await expectRefused(dialog.getByLabel("Pago em"), "Use uma data até 15/03/2027.");
	await expect(dialog.getByLabel("Descrição")).toBeFocused();
	await expect(dialog.getByLabel("Descrição")).toBeInViewport();

	// Fixing one field takes back only its own message.
	await dialog.getByLabel("Descrição").fill("Despesa Teste");
	await expect(dialog.getByText("Informe a descrição.")).toHaveCount(0);
	await expect(dialog.getByText("Escolha a categoria.")).toBeVisible();
});

test("a page form shows every wrong field at once and starts at the first @phone", async ({
	page,
}) => {
	await openNewAppointment(page, SLUG);
	await page.getByLabel("Data", { exact: true }).fill("");
	await page.getByLabel("Material a repassar").fill("abc");
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expectRefused(page.getByLabel("Data", { exact: true }), "Informe a data.");
	await expectRefused(page.getByLabel("Paciente"), "Escolha o paciente.");
	await expectRefused(page.getByLabel("Valor", { exact: true }), "Informe o valor.");
	await expectRefused(
		page.getByLabel("Material a repassar"),
		"Material a repassar inválido. Use um número como 50,00.",
	);
	await expect(page.getByLabel("Data", { exact: true })).toBeFocused();
	await expect(page.getByLabel("Data", { exact: true })).toBeInViewport();
});

test("the clinic's data refuse a blank or out of range number in the app's words", async ({
	page,
}) => {
	await openSettings(page, SLUG);
	const days = page.getByLabel("Antecedência do alerta de retorno (dias)");
	const save = page.getByRole("button", { name: "Salvar", exact: true });
	await page.getByLabel("Nome da clínica").fill("");
	await days.fill("");
	await save.click();
	await expectRefused(page.getByLabel("Nome da clínica"), "Informe o nome.");
	await expectRefused(days, "Informe um número de 0 a 365.");
	await days.fill("400");
	await save.click();
	await expectRefused(days, "Use um número inteiro de 0 a 365.");
});

test("a birth date ahead is told with the other mistakes, at its field @phone", async ({
	page,
}, testInfo) => {
	await openPatients(page, SLUG);
	const dialog = await startPatient(page, { birthDate: "2030-01-01" });
	const birthDate = dialog.getByLabel("Data de nascimento");
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await expectRefused(dialog.getByLabel("Nome", { exact: true }), "Informe o nome.");
	await expectRefused(birthDate, "Use uma data até 15/03/2027.");
	await birthDate.fill("");
	await dialog
		.getByLabel("Nome", { exact: true })
		.fill(uniqueName(testInfo, "Paciente Campos"));
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await page.getByRole("button", { name: "Abrir ficha" }).click();

	await openRegistration(page);
	await page.getByLabel("Data de nascimento").fill("2030-01-01");
	await page.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(
		page.getByLabel("Data de nascimento"),
		"Use uma data até 15/03/2027.",
	);
	await expect(page.getByLabel("Data de nascimento")).toBeFocused();
});

test("a text past its limit is told once, at the field", async ({ page }, testInfo) => {
	await openPatients(page, SLUG);
	const dialog = await startPatient(page, {
		name: uniqueName(testInfo, "Paciente Texto"),
		notes: "a".repeat(2010),
	});
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	const notes = dialog.getByLabel("Observações");
	const problem = "2010 de 2000 caracteres: encurte o texto em 10.";
	await expectRefused(notes, problem);
	await expect(notes).toBeFocused();
	await expect(dialog.getByText(problem)).toHaveCount(1);
	await expect(dialog.getByText(/no máximo/)).toHaveCount(0);
	await notes.fill("Curto.");
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
});

test("what a date says of itself wins over “it is missing”", async ({ page }) => {
	await openScreen(page, `/${SLUG}/despesas`, "Despesas");
	await page.getByRole("button", { name: "Nova despesa" }).click();
	const dialog = page.getByRole("dialog", { name: "Nova despesa" });
	const dueDate = dialog.getByLabel("Vencimento");
	await dueDate.fill("");
	// The day only: the rest stays blank.
	await dueDate.pressSequentially("15");
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expectRefused(
		dueDate,
		"Data incompleta ou inexistente. Confira o dia e o mês.",
	);
});

test("who is missing is said right under the search field @phone", async ({ page }) => {
	await openNewAppointment(page, SLUG);
	await expect(page.getByRole("option").first()).toBeVisible();
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	const field = page.getByLabel("Paciente", { exact: true });
	await expectRefused(field, "Escolha o paciente.");
	const [box, message, list] = await Promise.all(
		[field, page.getByText("Escolha o paciente."), page.getByRole("listbox")].map(
			(part) => part.boundingBox(),
		),
	);
	expect(message?.y).toBeGreaterThan(box?.y ?? Number.NaN);
	expect(message?.y).toBeLessThan(list?.y ?? Number.NaN);
});

test("an invoice says what is missing, and one thing only of a date ahead", async ({
	page,
}) => {
	await openNewAppointment(page, SLUG);
	await fillAppointment(page, { amount: "50", invoice: true });
	await page.getByRole("button", { name: "Mudar dados da nota" }).click();
	await page.getByLabel("Valor da nota").fill("");
	await page.getByLabel("Alíquota do imposto").fill("");
	await page.getByLabel("Emitida em").fill("2029-01-01");
	await expect(page.getByText(/está a mais de um ano/)).toHaveCount(0);
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await expectRefused(page.getByLabel("Valor da nota"), "Informe o valor.");
	await expectRefused(page.getByLabel("Alíquota do imposto"), "Informe o percentual.");
	await expectRefused(page.getByLabel("Emitida em"), "Use uma data até 15/03/2027.");
	await expect(page.getByText(/está a mais de um ano/)).toHaveCount(0);
});

test("the options that failed to load are asked for again at the next move", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/HTTP 500/);
	expectProblem(/console error/);
	const name = uniqueName(testInfo, "Parceira Nova");
	await openSettings(page, SLUG, "Parceiros");
	// Every read but the shell and the options goes through: they fail once saved.
	let failing = false;
	await page.route("**/_serverFn/**", (route) => {
		if (!failing || route.request().method() !== "GET") return route.fallback();
		return route.fulfill({ status: 500, contentType: "text/plain", body: "erro" });
	});
	await page.getByRole("button", { name: "Novo parceiro" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Nome").fill(name);
	await dialog.getByLabel("Comissão").fill("40");
	failing = true;
	await dialog.getByRole("button", { name: "Salvar" }).click();
	await expect(dialog).toBeHidden();
	failing = false;
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await menu.getByRole("link", { name: "Atendimentos" }).first().click();
	await page.getByRole("main").getByRole("link", { name: "Novo atendimento" }).click();
	await expect(page.getByLabel("Parceiro", { exact: true })).toContainText(name);
});

test("a failed save keeps its message until the next answer, and typing takes it back", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/net::ERR_FAILED/);
	await openScreen(page, `/${SLUG}/pacientes`, "Pacientes");
	const dialog = await startPatient(page, {
		name: uniqueName(testInfo, "Paciente Falha"),
	});
	const save = dialog.getByRole("button", { name: "Cadastrar" });
	await onNextPost(page, (route) => route.abort("failed"));
	await save.click();
	const alert = dialog.getByRole("alert");
	await expect(alert).toHaveText(FAILED);
	// Changing a field takes back what was said about the attempt before.
	await dialog.getByLabel("Observações").fill("Outra tentativa.");
	await expect(alert).toHaveCount(0);

	await onNextPost(page, (route) => route.abort("failed"));
	await save.click();
	await expect(alert).toHaveText(FAILED);
	let answer = () => {};
	const held = new Promise<void>((resolve) => {
		answer = resolve;
	});
	await onNextPost(page, async (route) => {
		await held;
		await route.continue();
	});
	await save.click();
	await expect(dialog.getByRole("button", { name: "Salvando…" })).toBeVisible();
	await expect(alert).toHaveText(FAILED);
	answer();
	await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
});

test("a page form takes the person to the message of a failed save @phone", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/net::ERR_FAILED/);
	await openNewAppointment(page, SLUG);
	await pickNewPatient(page, uniqueName(testInfo, "Paciente Falha"));
	await fillAppointment(page, { amount: "50" });
	await onNextPost(page, (route) => route.abort("failed"));
	const save = page.getByRole("button", { name: "Salvar", exact: true });
	await save.click();
	const alert = page.getByRole("alert").filter({ hasText: FAILED });
	await expect(alert).toBeInViewport();
	await expect(alert).toBeFocused();
	await save.click();
	await expect(page.getByText("Atendimento criado.")).toBeVisible();
});

test("a dialog that is closing takes no more taps", async ({ page }) => {
	await openPatients(page, SLUG);
	const dialog = await startPatient(page, {});
	// Looked at as soon as it changes: the closing animation lasts a moment.
	const closing = await dialog.evaluate((content) => {
		const cancel = [...content.querySelectorAll("button")].find(
			(button) => button.textContent === "Cancelar",
		);
		return new Promise<{ isOnThePage: boolean; isInert: boolean }>((resolve) => {
			new MutationObserver(() =>
				resolve({
					isOnThePage: content.isConnected,
					isInert: content.matches("[inert]"),
				}),
			).observe(content, { attributes: true, attributeFilter: ["data-state"] });
			cancel?.click();
		});
	});
	expect(closing).toEqual({ isOnThePage: true, isInert: true });
	await expect(dialog).toBeHidden();
});

test("when the server fails, the header and menu stay and only the screen says so @phone", async ({
	page,
	expectProblem,
}) => {
	expectProblem(/HTTP 500/);
	expectProblem(/console error/);
	await openScreen(page, `/${SLUG}/retornos`, "Retornos");
	await page.route("**/_serverFn/**", (route) =>
		route.fulfill({ status: 500, contentType: "text/plain", body: "erro" }),
	);
	const menu = page.getByRole("navigation", { name: "Navegação principal" });
	await menu.getByRole("link", { name: "Atendimentos" }).first().click();
	await expect(page.getByRole("heading", { name: "Algo deu errado" })).toBeVisible();
	await expect(menu).toBeVisible();
	await page.unrouteAll();
	await page.getByRole("button", { name: "Tentar de novo" }).click();
	await expect(page.getByRole("heading", { name: "Atendimentos" })).toBeVisible();
});
