import { eq } from "drizzle-orm";
import type { AccessStore, SessionAccount } from "../core/ports/index.ts";
import { createAccessStore, createAccountRegistry } from "../infra/auth/accounts.ts";
import {
	createPasswordAttempts,
	type PasswordAttemptRules,
} from "../infra/auth/attempt-limiter.ts";
import {
	ACCOUNT_PASSWORD_ATTEMPT_LIMIT,
	type Auth,
	createAuth,
	PASSWORD_ATTEMPT_LIMIT,
} from "../infra/auth/auth.ts";
import { createSessionAccount } from "../infra/auth/session-account.ts";
import { withConnection } from "../infra/db/client.ts";
import { session as sessionTable } from "../infra/db/schema.ts";
import type { TestApp } from "./test-app.ts";

/** Invented, for tests only. */
const TEST_SECRET = "test-secret-test-secret-test-secret-0000";

/**
 * What `grantClinicAccess` runs on: the auth library over the test database.
 *
 * Example: `createTestAccessStore(app)`.
 */
export function createTestAccessStore({ db }: Pick<TestApp, "db">): AccessStore {
	return createAccessStore(db, TEST_SECRET);
}

/** A signed-in browser, as far as the server sees one: its cookies. */
export type TestSession = Headers;

/**
 * Real sign-in accounts for use-case tests: the auth library over the test
 * database, wired as the web app wires it (sign-up closed, one count of
 * password attempts, sign-in through the connection gate).
 */
export interface TestAccounts {
	/** Creates the account, as the maintenance script does; answers its user id. */
	register(email: string, password: string): Promise<string>;
	/** Signs in and answers the session; rejects when the password is wrong. */
	signIn(email: string, password: string, userAgent?: string): Promise<TestSession>;
	signOut(session: TestSession): Promise<void>;
	/** The user id the session belongs to, or null once it was closed. */
	userOf(session: TestSession): Promise<string | null>;
	/** Rewrites when a session began, was last used or expires. */
	setTimes(
		session: TestSession,
		times: { createdAt?: Date; updatedAt?: Date; expiresAt?: Date },
	): Promise<void>;
	/** What a request with this session would get. */
	accountFor(session: TestSession): SessionAccount;
}

async function signIn(
	auth: Auth,
	email: string,
	password: string,
	userAgent = "",
): Promise<Headers> {
	const { headers } = await auth.api.signInEmail({
		body: { email, password },
		headers: new Headers({ "user-agent": userAgent }),
		returnHeaders: true,
	});
	const cookies = headers.getSetCookie().map((cookie) => cookie.split(";")[0]);
	return new Headers({ cookie: cookies.join("; ") });
}

/** The limits of the web app. */
const APP_LIMITS: PasswordAttemptRules = {
	perSession: PASSWORD_ATTEMPT_LIMIT,
	perAccount: ACCOUNT_PASSWORD_ATTEMPT_LIMIT,
};

/**
 * `limits` replaces the app's attempt limits, for a test that would otherwise
 * need dozens of password checks (each one hashes) to reach them.
 *
 * Example: `const accounts = createTestAccounts(createTestApp())`.
 */
export function createTestAccounts(
	app: Pick<TestApp, "db">,
	limits: PasswordAttemptRules = APP_LIMITS,
): TestAccounts {
	const { db } = app;
	const auth = createAuth({ db, secret: TEST_SECRET });
	const attempts = createPasswordAttempts(limits);
	return {
		register: (email, password) =>
			createAccountRegistry(db, TEST_SECRET).register({
				email,
				password,
				name: "Pessoa Teste",
			}),
		signIn: (email, password, userAgent) =>
			withConnection(db, () => signIn(auth, email, password, userAgent)),
		async signOut(session) {
			await withConnection(db, () => auth.api.signOut({ headers: session }));
		},
		async userOf(session) {
			const found = await withConnection(db, () =>
				auth.api.getSession({ headers: session }),
			);
			return found?.user.id ?? null;
		},
		async setTimes(session, times) {
			const found = await withConnection(db, () =>
				auth.api.getSession({ headers: session }),
			);
			if (!found) throw new Error("Expected an open session, got one already closed.");
			await db
				.update(sessionTable)
				.set(times)
				.where(eq(sessionTable.id, found.session.id));
		},
		accountFor: (session) =>
			createSessionAccount({ db, auth, headers: () => session, attempts }),
	};
}
