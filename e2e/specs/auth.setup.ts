import { MAIN_USER, OTHER_USER } from "../support/accounts.ts";
import { test as setup, signIn } from "../support/fixtures.ts";
import { MAIN_STATE, OTHER_STATE, SIGNED_OUT } from "../support/sessions.ts";

/*
 * Signs each shared user in once and saves the session for the other projects
 * (support/sessions.ts explains why).
 */

setup.use({ storageState: SIGNED_OUT });

setup("sign in the main user", async ({ page }) => {
	await signIn(page, MAIN_USER);
	await page.context().storageState({ path: MAIN_STATE });
});

setup("sign in the other clinic's user", async ({ page }) => {
	await signIn(page, OTHER_USER);
	await page.context().storageState({ path: OTHER_STATE });
});
