import type { Page } from "@playwright/test";
import { MAIN_USER, OTHER_USER, SUITE_PASSWORD } from "../support/accounts.ts";
import {
	fillAppointment,
	interactive,
	openNewAppointment,
	pickNewPatient,
} from "../support/appointment-screens.ts";
import { expect, signIn, test } from "../support/fixtures.ts";
import {
	openPatients,
	patientDialog,
	patientRows,
	searchPatients,
	startPatient,
} from "../support/patient-screen.ts";
import { openScreen, uniqueName } from "../support/screen.ts";
import {
	endSession,
	keepEditing,
	signInAgain,
	signInDialog,
} from "../support/session-screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";
import { WORKSHOPS } from "../support/workshops.ts";

/*
 * What a screen left without a session shows, to whom, and what leaves it:
 * the page hidden while it asks, the browser's "back", another account, and
 * searches made as the name is typed. Every test has a session of its own.
 */

test.use({ storageState: SIGNED_OUT });

const SLUG = WORKSHOPS.session.slug;
const SEARCH_ENDED = "Sua sessão terminou. Entre de novo para buscar.";

test.beforeEach(async ({ page }) => signIn(page, MAIN_USER));

/** The browser's "back", refusing to lose the form; answers what was asked. */
async function refuseToGoBack(page: Page): Promise<string> {
	const asked = page.waitForEvent("dialog");
	await page.evaluate(() => window.history.back());
	const question = await asked;
	await question.dismiss();
	// Time for a page load that must not happen.
	await page.waitForTimeout(800);
	return question.message();
}

/** What the patient picker offers. */
const suggestions = (page: Page) =>
	page.getByRole("listbox", { name: "Resultados" }).getByRole("option");

const LOSE_FORM = "Descartar as alterações deste formulário?";

test("“back” refused keeps a page form, before and after the sign-in is declined @phone", async ({
	page,
}, testInfo) => {
	await openScreen(page, `/${SLUG}/atendimentos`, "Atendimentos");
	await page.getByRole("main").getByRole("link", { name: "Novo atendimento" }).click();
	await expect(page.getByRole("heading", { name: "Novo atendimento" })).toBeVisible();
	const amount = page.getByLabel("Valor", { exact: true });
	await interactive(amount);
	await pickNewPatient(page, uniqueName(testInfo, "Paciente Volta"));
	await fillAppointment(page, { amount: "50" });
	await endSession(page);
	expect(await refuseToGoBack(page)).toBe(LOSE_FORM);
	await expect(amount).toHaveValue(/^50(,00)?$/);

	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await keepEditing(page);
	expect(await refuseToGoBack(page)).toBe(LOSE_FORM);
	await expect(amount).toHaveValue(/^50(,00)?$/);
	expect(new URL(page.url()).pathname).toBe(`/${SLUG}/atendimentos/novo`);

	// The form still works: it asks, signs in and saves.
	await page.getByRole("button", { name: "Salvar", exact: true }).click();
	await signInAgain(page);
	await expect(page.getByText("Atendimento criado.")).toBeVisible();
});

test("“back” refused keeps a dialog, and the sign-in asked over it", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Volta");
	await page.goto(`/${SLUG}`);
	await page
		.getByRole("navigation", { name: "Navegação principal" })
		.getByRole("link", { name: "Pacientes" })
		.first()
		.click();
	await expect(page.getByRole("heading", { name: "Pacientes" })).toBeVisible();
	const dialog = await startPatient(page, { name });
	await endSession(page);
	expect(await refuseToGoBack(page)).toBe(LOSE_FORM);
	await expect(dialog.getByLabel("Nome", { exact: true })).toHaveValue(name);

	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await expect(signInDialog(page)).toBeVisible();
	expect(await refuseToGoBack(page)).toBe(LOSE_FORM);
	await signInAgain(page);
	await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
});

test("“back” over the sign-in never shows the page; accepted, it goes to the login @phone", async ({
	page,
}, testInfo) => {
	await openPatients(page, SLUG);
	const name = uniqueName(testInfo, "Paciente Volta");
	const dialog = await startPatient(page, { name });
	await endSession(page);
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await expect(signInDialog(page)).toBeVisible();
	expect(await refuseToGoBack(page)).toBe(LOSE_FORM);
	await expect(signInDialog(page)).toBeVisible();
	for (const hidden of [page.locator("main h1"), page.locator("#patient-name")]) {
		await expect(hidden).toBeHidden();
	}

	const asked = page.waitForEvent("dialog").then((question) => question.accept());
	await page.evaluate(() => window.history.back());
	await asked;
	await page.waitForURL(/\/login\?/);
	await expect(page.getByLabel("Senha")).toBeVisible();
	expect(decodeURIComponent(page.url())).not.toContain(name);
});

test("the page is hidden while it asks who is there @phone", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Coberto");
	await openPatients(page, SLUG);
	const dialog = await startPatient(page, { name });
	await endSession(page);
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await expect(signInDialog(page)).toBeVisible();
	const covered = [page.locator("main h1"), page.locator("#patient-name")];
	for (const part of covered) await expect(part).toBeHidden();
	await expect(signInDialog(page).getByLabel("Senha")).toBeVisible();

	await signInDialog(page).getByRole("button", { name: "Cancelar" }).click();
	for (const part of covered) await expect(part).toBeHidden();
	await page.getByRole("button", { name: "Continuar editando" }).click();
	await expect(dialog.getByLabel("Nome", { exact: true })).toHaveValue(name);
	await expect(dialog.getByLabel("Nome", { exact: true })).toBeVisible();
	// The focus is back in the form, not on the page behind it.
	await expect(dialog.locator(":focus")).toHaveCount(1);
});

test("another account sees nothing of the page while the login is on its way", async ({
	page,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Alheio");
	await openPatients(page, SLUG);
	const form = await startPatient(page, { name });
	await endSession(page);
	await form.getByRole("button", { name: "Cadastrar" }).click();
	// As the page starts to leave, however long the login takes to come. All of
	// it: the dialogs are outside the page's own tree.
	const seen: string[] = [];
	await page.exposeFunction("tellSeen", (text: string) => seen.push(text));
	await page.evaluate(() => {
		window.addEventListener("beforeunload", () => {
			const { tellSeen } = window as unknown as { tellSeen(text: string): void };
			// biome-ignore lint/performance/useDomNodeTextContent: only what is visible
			tellSeen(document.body.innerText.trim());
			const name = document.querySelector("#patient-name");
			tellSeen(name ? getComputedStyle(name).visibility : "gone");
		});
	});
	const dialog = signInDialog(page);
	await dialog.getByLabel("E-mail").fill(OTHER_USER.email);
	await dialog.getByLabel("Senha").fill(SUITE_PASSWORD);
	await dialog.getByRole("button", { name: "Entrar" }).click();
	await page.waitForURL(/\/outra$/);
	expect(seen).toEqual(["", "hidden"]);
});

test("another account signed in on another tab saves nothing from this one", async ({
	page,
	context,
	openBrowser,
}, testInfo) => {
	const name = uniqueName(testInfo, "Paciente Outra Aba");
	await openPatients(page, SLUG);
	const form = await startPatient(page, { name });
	await endSession(page);
	const otherTab = await context.newPage();
	await signIn(otherTab, OTHER_USER);

	const refused = page.waitForRequest((request) => request.method() === "POST");
	await form.getByRole("button", { name: "Cadastrar" }).click();
	const request = await refused;
	await expect(signInDialog(page)).toBeVisible();
	expect(request.url()).not.toContain(name);
	// The account travels in a header, never in the address.
	const account = request.headers()["x-gcop-page-account"] ?? "";
	expect(account).not.toBe("");
	expect(request.url()).not.toContain(account);

	const owner = await openBrowser({ storageState: SIGNED_OUT });
	await signIn(owner, MAIN_USER);
	await openPatients(owner, SLUG);
	await searchPatients(owner, name);
	await expect(owner.getByText("Nenhum paciente encontrado.")).toBeVisible();

	// Whoever owns the form signs in again, and it is saved as theirs.
	await signInAgain(page);
	await expect(page.getByText("Paciente cadastrado.")).toBeVisible();
	await expect(patientRows(page, name)).toHaveCount(1);
});

test("a search as the name is typed asks to sign in once, and then waits to be told", async ({
	page,
}) => {
	await openNewAppointment(page, SLUG);
	const patient = page.getByLabel("Paciente", { exact: true });
	await expect(suggestions(page).first()).toBeVisible();
	await fillAppointment(page, { amount: "50" });
	await endSession(page);
	await patient.fill("pac");
	await keepEditing(page);
	const alert = page.getByRole("alert").filter({ hasText: SEARCH_ENDED });
	await expect(alert).toBeVisible();
	// The list answered something else than what is typed.
	await expect(suggestions(page)).toHaveCount(0);

	const searched = page.waitForResponse(/\/_serverFn\//);
	await patient.fill("paciente");
	await searched;
	await expect(alert).toBeVisible();
	await expect(signInDialog(page)).toHaveCount(0);

	await page.getByRole("button", { name: "Tentar de novo" }).click();
	await signInAgain(page);
	await expect(alert).toHaveCount(0);
	await expect(patientDialog(page)).toHaveCount(0);
});

test("a search of the patients that fails takes the old list away", async ({
	page,
	expectProblem,
}, testInfo) => {
	expectProblem(/HTTP 500/);
	const name = uniqueName(testInfo, "Paciente Lista");
	await openPatients(page, SLUG);
	const dialog = await startPatient(page, { name });
	await dialog.getByRole("button", { name: "Cadastrar" }).click();
	await expect(patientRows(page, name)).toHaveCount(1);
	await endSession(page);
	await searchPatients(page, "outra busca");
	await signInAgain(page);
	await expect(page.getByText("Nenhum paciente encontrado.")).toBeVisible();
	await page.route("**/_serverFn/**", (route) =>
		route.fulfill({ status: 500, contentType: "text/plain", body: "erro" }),
	);
	await searchPatients(page, name);
	await expect(page.getByRole("alert")).toHaveText(
		"Não foi possível buscar. Tente de novo.",
	);
	await expect(page.getByText("Nenhum paciente encontrado.")).toHaveCount(0);
});
