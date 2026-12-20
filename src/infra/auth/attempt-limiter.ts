/** At most `max` attempts per key in each `window` (seconds). */
export interface AttemptRule {
	window: number;
	max: number;
}

export interface AttemptLimiter {
	/** Counts one attempt for `key`; false when it is over the limit. */
	allow(key: string): boolean;
	/** Whether `key` still has an attempt left, without counting one. */
	hasRoom(key: string): boolean;
}

interface AttemptWindow {
	startedAt: number;
	count: number;
}

/**
 * Counts attempts per key in memory, in fixed windows that start at a key's
 * first attempt: at most `max` in any window, and a refused attempt does not
 * push the end of the wait further away. (The auth library's own limiter
 * measures its window from the last allowed request instead.) It exists
 * because that limiter only sees HTTP requests to `/api/auth/*`, and a
 * password change reaches the library from a server function. One process
 * serves the app; a restart forgets the counts.
 *
 * Example: `createAttemptLimiter({ window: 60, max: 10 }).allow(sessionId)`.
 */
export function createAttemptLimiter(
	rule: AttemptRule,
	now: () => number = Date.now,
): AttemptLimiter {
	const windows = new Map<string, AttemptWindow>();

	/** The key's running window, after dropping every window that is over. */
	function current(key: string, at: number): AttemptWindow | undefined {
		for (const [other, entry] of windows) {
			if (at - entry.startedAt >= rule.window * 1000) windows.delete(other);
		}
		return windows.get(key);
	}

	return {
		hasRoom(key) {
			return (current(key, now())?.count ?? 0) < rule.max;
		},
		allow(key) {
			const at = now();
			const entry = current(key, at) ?? { startedAt: at, count: 0 };
			entry.count += 1;
			windows.set(key, entry);
			return entry.count <= rule.max;
		},
	};
}

/** Who is trying to change a password: one session of one account. */
export interface PasswordAttempt {
	sessionId: string;
	userId: string;
}

export interface PasswordAttemptRules {
	perSession: AttemptRule;
	perAccount: AttemptRule;
}

export interface PasswordAttempts {
	/** Counts the attempt; false when the session or the account is over its limit. */
	allow(attempt: PasswordAttempt): boolean;
}

/**
 * The limit on password-change attempts: a budget per session and a higher
 * ceiling per account.
 *
 * Per session, so that someone holding one stolen session cannot use up the
 * owner's attempts and keep them out of the form. The ceiling, so that the
 * guess rate does not grow without bound with the number of sessions held.
 * An attempt refused by its session's budget does not count for the account.
 *
 * Example: `createPasswordAttempts({ perSession: { window: 60, max: 10 },
 * perAccount: { window: 60, max: 30 } }).allow({ sessionId, userId })`.
 */
export function createPasswordAttempts(
	rules: PasswordAttemptRules,
	now: () => number = Date.now,
): PasswordAttempts {
	const sessions = createAttemptLimiter(rules.perSession, now);
	const accounts = createAttemptLimiter(rules.perAccount, now);
	return {
		allow({ sessionId, userId }) {
			if (!accounts.hasRoom(userId)) return false;
			if (!sessions.allow(sessionId)) return false;
			return accounts.allow(userId);
		},
	};
}
