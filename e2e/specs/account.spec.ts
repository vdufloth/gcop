import type { Locator, Page } from "@playwright/test";
import {
	ACCOUNT_CLINIC,
	ACCOUNT_USERS,
	ALTERNATE_PASSWORD,
	changingUser,
} from "../support/account-users.ts";
import { SUITE_PASSWORD, type SuiteUser } from "../support/accounts.ts";
import { expect, test } from "../support/fixtures.ts";
import { accountMenu, expectRefused, figureOf, openScreen } from "../support/screen.ts";
import { hasSession } from "../support/session-screen.ts";
import { SIGNED_OUT } from "../support/sessions.ts";

/*
 * "Minha conta": the signed-in user changes their own password. Every test
 * signs in afresh with a user of its own (support/account-users.ts).
 */

test.use({ storageState: SIGNED_OUT });

const ACCOUNT_PATH = `/${ACCOUNT_CLINIC.slug}/conta`;
const REFUSED_SIGN_IN = /HTTP 401: POST .*\/api\/auth\/sign-in\/email/;
const WRONG_PASSWORD = "senha-errada-123";

function signedInMark(page: Page): Locator {
	return accountMenu(page);
}

async function fillSignIn(
	page: Page,
	user: SuiteUser,
	password: string,
): Promise<void> {
	await page.goto("/login");
	await page.getByLabel("E-mail").fill(user.email);
	await page.getByLabel("Senha").fill(password);
	await page.getByRole("button", { name: "Entrar" }).click();
}

/**
 * Signs in with whichever of the two suite passwords is in force and answers
 * it. A test that changes a password leaves the other one behind, so a
 * repeated run (or a retry after a failure halfway) cannot assume which it is.
 */
async function signInWithCurrentPassword(page: Page, user: SuiteUser): Promise<string> {
	const signedIn = signedInMark(page);
	await fillSignIn(page, user, SUITE_PASSWORD);
	await expect(signedIn.or(page.getByRole("alert"))).toBeVisible();
	if (await signedIn.isVisible()) return SUITE_PASSWORD;
	await fillSignIn(page, user, ALTERNATE_PASSWORD);
	await expect(signedIn).toBeVisible();
	return ALTERNATE_PASSWORD;
}

function otherPassword(current: string): string {
	return current === SUITE_PASSWORD ? ALTERNATE_PASSWORD : SUITE_PASSWORD;
}

async function openAccount(page: Page): Promise<void> {
	await openScreen(page, ACCOUNT_PATH, "Minha conta");
}

async function submitPasswords(
	page: Page,
	current: string,
	next: string,
	confirmation: string = next,
): Promise<void> {
	await page.getByLabel("Senha atual").fill(current);
	await page.getByLabel("Nova senha", { exact: true }).fill(next);
	await page.getByLabel("Repita a nova senha").fill(confirmation);
	await page.getByRole("button", { name: "Alterar senha" }).click();
}

/** The message is at the field it is about, which has the focus. */
async function expectRefusal(page: Page, label: string, message: string) {
	const field = page.getByLabel(label, { exact: true });
	await expectRefused(field, message);
	await expect(field).toBeFocused();
	await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Alterar senha" })).toBeEnabled();
}

test("the account screen shows who is signed in @phone", async ({
	page,
	expectProblem,
}) => {
	expectProblem(REFUSED_SIGN_IN);
	const user = ACCOUNT_USERS.refused;
	await signInWithCurrentPassword(page, user);
	await openAccount(page);
	await expect(page).toHaveTitle(`Minha conta · ${ACCOUNT_CLINIC.name} · GCOP`);
	await expect(figureOf(page, "Nome")).toHaveText(user.name);
	await expect(figureOf(page, "E-mail")).toHaveText(user.email);
	await expect(figureOf(page, "Papel")).toHaveText("Responsável");
	// What lets a password manager update the right account.
	await expect(page.getByLabel("Senha atual")).toHaveAttribute(
		"autocomplete",
		"current-password",
	);
	await expect(page.getByLabel("Nova senha", { exact: true })).toHaveAttribute(
		"autocomplete",
		"new-password",
	);
});

test("each mistake in the form gets its own message and changes nothing", async ({
	page,
	openBrowser,
	expectProblem,
}) => {
	expectProblem(REFUSED_SIGN_IN);
	const user = ACCOUNT_USERS.refused;
	const current = await signInWithCurrentPassword(page, user);
	const next = otherPassword(current);
	await openAccount(page);

	await submitPasswords(page, current, next, `${next}x`);
	await expectRefusal(
		page,
		"Repita a nova senha",
		"A confirmação não é igual à nova senha.",
	);
	await submitPasswords(page, current, "curta-123");
	await expectRefusal(
		page,
		"Nova senha",
		"A nova senha deve ter pelo menos 10 caracteres.",
	);
	await submitPasswords(page, current, "x".repeat(129));
	await expectRefusal(
		page,
		"Nova senha",
		"A nova senha deve ter no máximo 128 caracteres.",
	);
	await submitPasswords(page, current, current);
	await expectRefusal(page, "Nova senha", "A nova senha deve ser diferente da atual.");
	await submitPasswords(page, WRONG_PASSWORD, next);
	await expectRefusal(page, "Senha atual", "Senha atual incorreta.");

	// Nothing changed: the same password still signs in elsewhere.
	const other = await openBrowser({ storageState: SIGNED_OUT });
	await fillSignIn(other, user, current);
	await expect(signedInMark(other)).toBeVisible();
});

test("changing the password keeps this session, ends the others and retires the old password @phone", async ({
	page,
	openBrowser,
	expectProblem,
}, testInfo) => {
	expectProblem(REFUSED_SIGN_IN);
	const user = changingUser(testInfo.project.name, testInfo.repeatEachIndex);
	const old = await signInWithCurrentPassword(page, user);
	const next = otherPassword(old);
	const other = await openBrowser({ storageState: SIGNED_OUT });
	await fillSignIn(other, user, old);
	await expect(signedInMark(other)).toBeVisible();
	await openAccount(other);
	await openAccount(page);

	await submitPasswords(page, old, next);
	await expect(page.getByRole("main").getByRole("status")).toHaveText(
		"Senha alterada.",
	);
	for (const label of ["Senha atual", "Nova senha", "Repita a nova senha"]) {
		await expect(page.getByLabel(label, { exact: true })).toHaveValue("");
	}
	// This device goes on with a new session.
	await page.reload();
	await expect(page.getByRole("heading", { name: "Minha conta" })).toBeVisible();

	// The other device finds out at its next action: it is asked to sign in again.
	await submitPasswords(other, next, old);
	await expect(
		other.getByRole("dialog", { name: "Sua sessão terminou" }),
	).toBeVisible();
	expect(await hasSession(other.context().request)).toBe(false);
	expect(await hasSession(page.request)).toBe(true);

	await fillSignIn(other, user, old);
	await expect(other.getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
	await fillSignIn(other, user, next);
	await expect(signedInMark(other)).toBeVisible();
});

test("the eleventh guess of a session is refused, even with the right password", async ({
	page,
	expectProblem,
}) => {
	expectProblem(REFUSED_SIGN_IN);
	const tooMany = "Muitas tentativas. Aguarde um minuto e tente de novo.";
	const current = await signInWithCurrentPassword(page, ACCOUNT_USERS.limited);
	await openAccount(page);
	for (let attempt = 1; attempt <= 10; attempt += 1) {
		await submitPasswords(page, WRONG_PASSWORD, otherPassword(current));
		await expectRefusal(page, "Senha atual", "Senha atual incorreta.");
	}
	await submitPasswords(page, WRONG_PASSWORD, otherPassword(current));
	await expect(page.getByRole("main").getByRole("alert")).toHaveText(tooMany);
	await submitPasswords(page, current, otherPassword(current));
	await expect(page.getByRole("main").getByRole("alert")).toHaveText(tooMany);
});
