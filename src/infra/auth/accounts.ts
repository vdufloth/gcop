import { eq } from "drizzle-orm";
import type { AccountRegistry } from "../../core/ports/account.ts";
import { type Db, withConnection } from "../db/client.ts";
import { user } from "../db/schema.ts";
import { createAuth } from "./auth.ts";

/**
 * Sign-in accounts through the authentication library, for the maintenance
 * scripts. Sign-up is open only on the instance built here, never on the one
 * the web app serves.
 *
 * Example: `createAccountRegistry(db, process.env.BETTER_AUTH_SECRET)`.
 */
export function createAccountRegistry(
	db: Db,
	secret: string | undefined,
): AccountRegistry {
	const auth = createAuth({ db, secret, allowSignUp: true });
	return {
		async findUserIdByEmail(email) {
			const [row] = await withConnection(db, () =>
				db.select({ id: user.id }).from(user).where(eq(user.email, email)),
			);
			return row?.id ?? null;
		},
		async register(account) {
			const created = await withConnection(db, () =>
				auth.api.signUpEmail({ body: account }),
			);
			return created.user.id;
		},
	};
}
