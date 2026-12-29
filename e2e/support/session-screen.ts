import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { MAIN_USER, SUITE_PASSWORD } from "./accounts.ts";

/* Steps of a session that ends while a screen is in use, by role and text only. */

/**
 * Whether the server takes this browser's cookies for a session that is on:
 * "/" sends whoever has one to their clinic, and anyone else to the login.
 *
 * Example: `expect(await hasSession(page.request)).toBe(false)`.
 */
export async function hasSession(request: APIRequestContext): Promise<boolean> {
	const answer = await request.get("/", { maxRedirects: 0 });
	const target = answer.headers().location;
	if (!target) throw new Error(`"/" answered ${answer.status()}, not a redirect`);
	return new URL(target, answer.url()).pathname !== "/login";
}

/** The page's session is over: its cookies are gone. Never on a shared session. */
export const endSession = (page: Page): Promise<void> => page.context().clearCookies();

export function signInDialog(page: Page): Locator {
	return page.getByRole("dialog", { name: "Sua sessão terminou" });
}

export function discardDialog(page: Page): Locator {
	return page.getByRole("dialog", { name: "Descartar alterações?" });
}

/** Signs in over the screen, with the account it is already filled in with. */
export async function signInAgain(page: Page): Promise<void> {
	const dialog = signInDialog(page);
	await expect(dialog.getByLabel("E-mail")).toHaveValue(MAIN_USER.email);
	await dialog.getByLabel("Senha").fill(SUITE_PASSWORD);
	await dialog.getByRole("button", { name: "Entrar" }).click();
	await expect(dialog).toBeHidden();
}

/** Gives up signing in, but not what was typed. */
export async function keepEditing(page: Page): Promise<void> {
	await signInDialog(page).getByRole("button", { name: "Cancelar" }).click();
	await discardDialog(page).getByRole("button", { name: "Continuar editando" }).click();
	await expect(discardDialog(page)).toBeHidden();
}
