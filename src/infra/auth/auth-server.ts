import { tanstackStartCookies } from "better-auth/tanstack-start";
import type { SessionAccount } from "../../core/ports/account.ts";
import { getDb } from "../db/client.ts";
import { createPasswordAttempts } from "./attempt-limiter.ts";
import {
	ACCOUNT_PASSWORD_ATTEMPT_LIMIT,
	type Auth,
	createAuth,
	PASSWORD_ATTEMPT_LIMIT,
} from "./auth.ts";
import { clientIpHeaderFromEnvironment } from "./client-address.ts";
import { createSessionAccount } from "./session-account.ts";

let instance: Auth | undefined;

/** Auth instance used by the web app (sets cookies through the framework). */
export function getAuth(): Auth {
	instance ??= createAuth({
		db: getDb(),
		secret: process.env.BETTER_AUTH_SECRET,
		clientIpHeader: clientIpHeaderFromEnvironment(process.env),
		plugins: [tanstackStartCookies()],
	});
	return instance;
}

/** One count for the whole process, so every request sees the same attempts. */
const passwordAttempts = createPasswordAttempts({
	perSession: PASSWORD_ATTEMPT_LIMIT,
	perAccount: ACCOUNT_PASSWORD_ATTEMPT_LIMIT,
});

/**
 * The account of the session in the given request headers, on the web app.
 *
 * Example: `getSessionAccount(() => getRequest().headers)`.
 */
export function getSessionAccount(headers: () => Headers): SessionAccount {
	return createSessionAccount({
		db: getDb(),
		auth: getAuth(),
		headers,
		attempts: passwordAttempts,
	});
}
