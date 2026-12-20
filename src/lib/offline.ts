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

/**
 * Keeps an answer the page already has (one that came with the server's HTML,
 * so `keptWhileOffline` never loaded it here). Browser only.
 *
 * Example: `keepForOffline(`shell:${slug}`, shell)`.
 */
export function keepForOffline(key: string, value: unknown): void {
	if (typeof window !== "undefined") kept.set(key, value);
}

/**
 * Runs `load`; if it fails only for lack of connection, answers what the
 * same key answered last time in this page, if anything. In the browser's
 * memory only (gone with the page, and with "Sair", which reloads it), and
 * never on the server, where one process serves everybody.
 *
 * Example: `keptWhileOffline(`shell:${slug}`, () => getClinicShell(...))`.
 */
export async function keptWhileOffline<T>(
	key: string,
	load: () => Promise<T>,
): Promise<T> {
	if (typeof window === "undefined") return load();
	try {
		const value = await load();
		kept.set(key, value);
		return value;
	} catch (error) {
		if (isOfflineError(error) && kept.has(key)) return kept.get(key) as T;
		throw error;
	}
}
