import { isNotFound, isRedirect } from "@tanstack/react-router";

/*
 * Moving between screens without connection. The pages themselves are never
 * cached (see `service-worker.js`): a screen that needs the server shows
 * "Sem conexão" (`components/offline-notice.tsx`) instead of a generic error,
 * and the clinic's header and menu stay, from what this page already had.
 */

/**
 * Whether an error only says the server could not be reached: the browser is
 * offline, or `fetch` failed before any answer (Chromium "Failed to fetch",
 * Safari "Load failed", Firefox "NetworkError when attempting to fetch").
 *
 * Example: `isOfflineError(new TypeError("Failed to fetch"))` → `true`.
 */
export function isOfflineError(
	error: unknown,
	// Node has a `navigator` without `onLine`: only an explicit false is offline.
	online: boolean = typeof navigator === "undefined" || navigator.onLine !== false,
): boolean {
	if (!online) return true;
	if (!(error instanceof TypeError)) return false;
	return /failed to fetch|load failed|networkerror/i.test(error.message);
}

/** Last answers kept in this page's memory, by key; never on the server. */
const kept = new Map<string, unknown>();

/** The keys last answered from memory, not by the server. */
const outdated = new Set<string>();

/**
 * Whether the last answer for `key` came from memory: it is shown, and must be
 * asked for again at the next chance.
 *
 * Example: `shouldReload: () => isOutdated(`options:${slug}`) || undefined`.
 */
export function isOutdated(key: string): boolean {
	return outdated.has(key);
}

/**
 * Keeps an answer the page already has (one that came with the server's HTML,
 * so `keptWhileUnreachable` never loaded it here). Browser only.
 *
 * Example: `keepForLater(`shell:${slug}`, shell)`.
 */
export function keepForLater(key: string, value: unknown): void {
	if (typeof window !== "undefined") kept.set(key, value);
}

/**
 * Whether a failed read says nothing about the person's access: no connection,
 * or a server that failed. A redirect (the session ended) and "not found" (the
 * clinic is gone, or no longer theirs) are answers, and must be obeyed.
 *
 * Example: `saysNothing(new Error("HTTP 500"))` → `true`; `saysNothing(notFound())` → `false`.
 */
function saysNothing(error: unknown): boolean {
	return !isRedirect(error) && !isNotFound(error);
}

/**
 * Runs `load`; if the server cannot be reached or fails, answers what the
 * same key answered last time in this page, if anything: the header and the
 * menu stay, and the screen itself says what went wrong. In the browser's
 * memory only (gone with the page, and with "Sair", which reloads it), and
 * never on the server, where one process serves everybody.
 *
 * Example: `keptWhileUnreachable(`shell:${slug}`, () => getClinicShell(...))`.
 */
export async function keptWhileUnreachable<T>(
	key: string,
	load: () => Promise<T>,
): Promise<T> {
	if (typeof window === "undefined") return load();
	try {
		const value = await load();
		kept.set(key, value);
		outdated.delete(key);
		return value;
	} catch (error) {
		if (!saysNothing(error) || !kept.has(key)) throw error;
		outdated.add(key);
		return kept.get(key) as T;
	}
}
