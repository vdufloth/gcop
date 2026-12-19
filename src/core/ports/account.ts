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
