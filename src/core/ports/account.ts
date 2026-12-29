import type { Repositories } from "./index.ts";

/** A sign-in account, as far as granting access to a clinic needs it. */
export interface NewAccount {
	/** Lowercase. */
	email: string;
	name: string;
	password: string;
}

/**
 * Sign-in accounts. Implemented by the authentication library, which owns the
 * password rules and hashing; nothing here ever returns a password.
 */
export interface AccountRegistry {
	/** The user id of the account with this e-mail (lowercase), if any. */
	findUserIdByEmail(email: string): Promise<string | null>;
	/** Creates the account and returns its user id. Never signs it in. */
	register(account: NewAccount): Promise<string>;
}

/**
 * Accounts and records together, for what must create a sign-in account and
 * give it a clinic in one go.
 */
export interface AccessStore {
	accounts: AccountRegistry;
	/**
	 * Runs `work` in one transaction: the account and the records are written
	 * together, or none is when it throws. `work` uses only what it receives.
	 */
	transaction<T>(
		work: (tx: { accounts: AccountRegistry; repos: Repositories }) => Promise<T>,
	): Promise<T>;
}

/** A signed-in user replacing their own password. */
export interface PasswordChange {
	userId: string;
	currentPassword: string;
	newPassword: string;
}

/**
 * How a password change ended. "too_many_attempts": tried too often in a
 * short time, nothing was checked. "signed_out": the request no longer has a
 * session of that user (it was closed meanwhile), nothing was checked.
 */
export type PasswordChangeOutcome =
	"changed" | "wrong_current_password" | "too_many_attempts" | "signed_out";

/** An open session of an account. Never its token, which is what signs in. */
export interface OpenSession {
	/** Names the session in the app; useless to sign in with. */
	id: string;
	/** What the browser said of itself when it signed in, as sent. */
	userAgent: string | null;
	startedAt: Date;
	/** Noted at most once a day: the last use may be up to a day later. */
	lastUsedAt: Date;
	/** The session of the request being served. */
	isCurrent: boolean;
}

/**
 * The account behind the session of the request being served. Only a
 * signed-in request has one; maintenance scripts do not.
 */
export interface SessionAccount {
	/**
	 * Replaces the password of the signed-in user when `currentPassword` is
	 * right, all or nothing. Every other session of that user is closed; the
	 * one making the request stays signed in. Attempts are limited.
	 */
	changePassword(change: PasswordChange): Promise<PasswordChangeOutcome>;
	/** The sessions of the signed-in user that still work, in no order. */
	openSessions(userId: string): Promise<OpenSession[] | "signed_out">;
	/**
	 * Ends one session of the signed-in user, at once. An id that is not of an
	 * open session of theirs (already ended, or another person's) changes
	 * nothing and answers the same "ended". The session making the request is
	 * never ended here ("current"): that is signing out.
	 */
	endSession(session: {
		userId: string;
		sessionId: string;
	}): Promise<"ended" | "current" | "signed_out">;
	/** Ends every session of the user but the one making the request; how many. */
	endOtherSessions(userId: string): Promise<number | "signed_out">;
}
