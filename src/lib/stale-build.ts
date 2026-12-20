/*
 * After a deploy, a page opened before it still runs the old build: when it
 * moves to a screen whose code it has not loaded yet, it asks for a file that
 * no longer exists and Vite fires `vite:preloadError`. Loading the page again
 * brings the new build. Once only: if the file is still missing right after a
 * reload (the server itself is broken), reloading again would loop forever,
 * so the error then goes to the screen as any other.
 */

/** Where the time of the last reload for this reason is kept (this tab only). */
const RELOADED_AT_KEY = "gcop:reloaded-for-new-build";

/** A second failure within this long of a reload means reloading did not help. */
export const RELOAD_GUARD_MS = 30_000;

/**
 * Whether to reload, given when the page last reloaded for this reason.
 *
 * Example: `shouldReloadForNewBuild(null, now)` → `true`;
 * `shouldReloadForNewBuild(now - 1000, now)` → `false`.
 */
export function shouldReloadForNewBuild(
	lastReloadAt: number | null,
	now: number,
): boolean {
	if (lastReloadAt === null || !Number.isFinite(lastReloadAt)) return true;
	return now - lastReloadAt >= RELOAD_GUARD_MS || now < lastReloadAt;
}

function readLastReload(storage: Storage): number | null {
	const kept = storage.getItem(RELOADED_AT_KEY);
	return kept === null ? null : Number(kept);
}

let watching = false;

/** Listens for `vite:preloadError` and reloads once (browser only). */
export function reloadOnStaleBuild(): void {
	if (watching) return;
	watching = true;
	window.addEventListener("vite:preloadError", (event) => {
		let storage: Storage | null = null;
		try {
			storage = window.sessionStorage;
		} catch {
			// Storage blocked: without a way to remember, never reload (no loop).
			return;
		}
		// Wall-clock time from the page's own timer: it keeps counting across
		// the reload, whatever `Date` was set to.
		const now = performance.timeOrigin + performance.now();
		if (!shouldReloadForNewBuild(readLastReload(storage), now)) return;
		storage.setItem(RELOADED_AT_KEY, String(now));
		// The reload replaces the error: Vite would otherwise throw it.
		event.preventDefault();
		window.location.reload();
	});
}
