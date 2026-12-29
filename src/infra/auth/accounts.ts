import { eq } from "drizzle-orm";
import type { AccessStore, AccountRegistry } from "../../core/ports/account.ts";
import { type Db, withConnection } from "../db/client.ts";
import { createRepositories } from "../db/repositories/index.ts";
import { user } from "../db/schema.ts";
import { createAuth } from "./auth.ts";

/** The accounts, querying `db` directly: for inside a transaction. */
function directRegistry(db: Db, secret: string | undefined): AccountRegistry {
	const auth = createAuth({ db, secret, allowSignUp: true });
	return {
		async findUserIdByEmail(email) {
			const [row] = await db
				.select({ id: user.id })
				.from(user)
				.where(eq(user.email, email));
			return row?.id ?? null;
		},
		async register(account) {
			const created = await auth.api.signUpEmail({ body: account });
			return created.user.id;
		},
	};
}

/** The same accounts, kept out of any open transaction. */
function gatedRegistry(db: Db, direct: AccountRegistry): AccountRegistry {
	return {
		findUserIdByEmail: (email) =>
			withConnection(db, () => direct.findUserIdByEmail(email)),
		register: (account) => withConnection(db, () => direct.register(account)),
	};
}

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
	return gatedRegistry(db, directRegistry(db, secret));
}

/**
 * The accounts and the clinics' records over the same database, for
 * `grantClinicAccess`. The library opens no transaction of its own (its
 * Drizzle adapter has them off), so what it writes joins the one opened here.
 *
 * Example: `createAccessStore(db, process.env.BETTER_AUTH_SECRET)`.
 */
export function createAccessStore(db: Db, secret: string | undefined): AccessStore {
	const accounts = directRegistry(db, secret);
	const repositories = createRepositories(db);
	return {
		accounts: gatedRegistry(db, accounts),
		transaction: (work) =>
			repositories.transaction((repos) => work({ accounts, repos })),
	};
}
