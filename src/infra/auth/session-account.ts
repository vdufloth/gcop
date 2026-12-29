import { isAPIError } from "better-auth/api";
import { and, eq, gt, ne } from "drizzle-orm";
import type {
	OpenSession,
	PasswordChange,
	PasswordChangeOutcome,
	SessionAccount,
} from "../../core/ports/account.ts";
import { type Db, withConnection, withTransaction } from "../db/client.ts";
import { session } from "../db/schema.ts";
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
 * The sessions are read and ended in the library's table, always by the user of
 * the session at hand, and no token leaves the database. The library's own calls
 * do not serve: `listSessions` answers tokens and refuses a session older than
 * a day (`freshAge`), and `revokeSession` takes a token. There is no session
 * cache (no `cookieCache`, no secondary storage), so a deleted row is over at the
 * device's next request. Turning a cache on would delay that.
 *
 * Example: `createSessionAccount({ db, auth, headers: () =>
 * getRequest().headers, attempts })`.
 */
export function createSessionAccount(parts: SessionAccountParts): SessionAccount {
	const { db, auth, attempts } = parts;
	/**
	 * This request's session when it is of `userId`. Null without one or, after
	 * signing in again as someone else, with another user's: either way the
	 * request cannot act for `userId`.
	 */
	async function currentSessionOf(userId: string, headers = parts.headers()) {
		const found = await auth.api.getSession({ headers });
		return found?.user.id === userId ? found.session : null;
	}
	return {
		changePassword(change) {
			const headers = parts.headers();
			return withTransaction(db, async () => {
				const current = await currentSessionOf(change.userId, headers);
				if (!current) return "signed_out";
				const attempt = { sessionId: current.id, userId: change.userId };
				if (!attempts.allow(attempt)) return "too_many_attempts";
				return replacePassword(auth, headers, change);
			});
		},
		openSessions(userId) {
			return withConnection(db, async () => {
				const current = await currentSessionOf(userId);
				return current ? readOpenSessions(db, userId, current.id) : "signed_out";
			});
		},
		endSession({ userId, sessionId }) {
			return withTransaction(db, async () => {
				const current = await currentSessionOf(userId);
				if (!current) return "signed_out";
				if (current.id === sessionId) return "current";
				await db
					.delete(session)
					.where(and(eq(session.id, sessionId), eq(session.userId, userId)));
				return "ended";
			});
		},
		endOtherSessions(userId) {
			return withTransaction(db, async () => {
				const current = await currentSessionOf(userId);
				if (!current) return "signed_out";
				const others = and(eq(session.userId, userId), ne(session.id, current.id));
				const ended = await db
					.delete(session)
					.where(others)
					.returning({ expiresAt: session.expiresAt });
				// Expired ones go too, but nobody was signed in with them.
				return ended.filter(({ expiresAt }) => expiresAt > new Date()).length;
			});
		},
	};
}

/** The user's sessions that have not expired. The token is not even read. */
async function readOpenSessions(
	db: Db,
	userId: string,
	currentId: string,
): Promise<OpenSession[]> {
	const rows = await db
		.select({
			id: session.id,
			userAgent: session.userAgent,
			startedAt: session.createdAt,
			lastUsedAt: session.updatedAt,
		})
		.from(session)
		.where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())));
	return rows.map((row) => ({ ...row, isCurrent: row.id === currentId }));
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
