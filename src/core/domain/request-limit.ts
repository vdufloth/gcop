/*
 * A limit of requests per key (a client's address) in fixed windows: at most
 * `max` requests from the key's first request until `window` seconds later.
 * A refused request does not move the end of the wait. Pure: the caller keeps
 * the windows and the clock (`server/public-request-limit.ts`).
 */

/** At most `max` requests per key in each `window` (seconds). */
export interface RequestRule {
	window: number;
	max: number;
}

/** One key's running window: when it started (ms) and how many came in it. */
export interface RequestWindow {
	startedAt: number;
	count: number;
}

export type RequestVerdict =
	| { allowed: true }
	| {
			allowed: false;
			/** Whole seconds until the window ends: the `Retry-After` value, at least 1. */
			retryAfterSeconds: number;
	  };

export interface CountedRequest {
	window: RequestWindow;
	verdict: RequestVerdict;
}

/** Whether the window has ended at `at` (ms), so the next request opens a new one. */
export function isWindowOver(
	window: RequestWindow,
	at: number,
	rule: RequestRule,
): boolean {
	return at - window.startedAt >= rule.window * 1000;
}

/**
 * Counts one request at `at` (ms) against the key's window (undefined: the key
 * has none yet, or it ended) and says whether it is allowed.
 *
 * Example: `countRequest(windows.get(address), Date.now(), { window: 60, max: 60 })`.
 */
export function countRequest(
	previous: RequestWindow | undefined,
	at: number,
	rule: RequestRule,
): CountedRequest {
	const running =
		previous === undefined || isWindowOver(previous, at, rule)
			? { startedAt: at, count: 0 }
			: previous;
	const window = { startedAt: running.startedAt, count: running.count + 1 };
	if (window.count <= rule.max) return { window, verdict: { allowed: true } };
	const remainingMs = running.startedAt + rule.window * 1000 - at;
	return {
		window,
		verdict: {
			allowed: false,
			retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
		},
	};
}
