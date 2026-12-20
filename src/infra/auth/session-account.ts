import { isAPIError } from "better-auth/api";
import type {
	PasswordChange,
	PasswordChangeOutcome,
	SessionAccount,
} from "../../core/ports/account.ts";
import { type Db, withTransaction } from "../db/client.ts";
import type { PasswordAttempts } from "./attempt-limiter.ts";
import type { Auth } from "./auth.ts";

export interface SessionAccountParts {
	db: Db;
	auth: Auth;
	/** Headers of the request being served, with the session cookie. */
	headers: () => Headers;
	/** One count for the whole process: every request must see the same attempts. */
	attempts: PasswordAttempts;
}

/**
 * The account of the session a request came with, through the authentication
 * library.
 *
 * A password change runs alone on the database, in one transaction: the
 * library deletes every session of the user, stores the new hash and opens a
 * new session for this request, and none of that may be seen half done (a
 * sign-in with the old password in between would survive the change) or be
 * left half done by a failure. Hashing happens inside, so other requests wait
 * a fraction of a second while a password changes.
 *
 * Example: `createSessionAccount({ db, auth, headers: () =>
 * getRequest().headers, attempts })`.
 */
export function createSessionAccount(parts: SessionAccountParts): SessionAccount {
	const { db, auth, attempts } = parts;
	return {
		changePassword(change) {
			const headers = parts.headers();
			return withTransaction(db, async () => {
				const found = await auth.api.getSession({ headers });
				// No session, or (after signing in again as someone else) another
				// user's: either way this request cannot act for `change.userId`.
				if (found?.user.id !== change.userId) return "signed_out";
				const attempt = { sessionId: found.session.id, userId: change.userId };
				if (!attempts.allow(attempt)) return "too_many_attempts";
				return replacePassword(auth, headers, change);
			});
		},
	};
}

/**
 * The library checks the current password, hashes the new one, deletes every
 * session of the user and opens a new one for this request (the web
 * instance's cookie plugin sends its cookie).
 */
async function replacePassword(
	auth: Auth,
	headers: Headers,
	change: PasswordChange,
): Promise<PasswordChangeOutcome> {
	try {
		await auth.api.changePassword({
			headers,
			body: {
				currentPassword: change.currentPassword,
				newPassword: change.newPassword,
				revokeOtherSessions: true,
			},
		});
		return "changed";
	} catch (error) {
		if (isAPIError(error) && error.body?.code === "INVALID_PASSWORD") {
			return "wrong_current_password";
		}
		throw error;
	}
}
