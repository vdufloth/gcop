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
}
