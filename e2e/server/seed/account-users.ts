import { ACCOUNT_CLINIC, accountUsers } from "../../support/account-users.ts";
import type { SeedKit } from "./seed-kit.ts";

/**
 * The users of the account specs: each password-change flow needs a user of
 * its own, because changing a password ends that user's other sessions.
 *
 * Example: `await seedAccountUsers(kit)`.
 */
export async function seedAccountUsers(kit: SeedKit): Promise<void> {
	for (const user of accountUsers()) {
		await kit.openClinic(ACCOUNT_CLINIC, user);
	}
}
