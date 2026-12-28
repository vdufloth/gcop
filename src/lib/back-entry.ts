/*
 * A history entry of its own for something open over the page (a sheet of the
 * bottom bar), so that the browser's "back" closes it and the page stays.
 *
 * The router must know nothing about it: told of the entry, it would load the
 * screen again and ask about an unsaved form. So the entry is made with the
 * browser's own `pushState`, not the one the router puts in its place, and
 * the "back" over it is stopped before the router's listener. Listeners on
 * `window` run in the order they were added (the capture phase does not come
 * first there), hence `watchBackEntries` before the router exists.
 */

/** Marks the entry in `history.state`. */
const MARK = "gcopBackEntry";

interface OpenEntry {
	/** The router's key of the page under it. */
	pageKey: unknown;
	onGone: () => void;
	/** `history.back()` was already asked for: twice would leave the page. */
	leaving: boolean;
}

let current: OpenEntry | null = null;

/** Call once, before the router is created. Does nothing on the server. */
export function watchBackEntries(): void {
	if (typeof window === "undefined") return;
	window.addEventListener("popstate", (event) => {
		if (current === null) return;
		const { pageKey, onGone } = current;
		current = null;
		// Several steps back at once land on another page: that one is the router's.
		if (event.state?.__TSR_key === pageKey) event.stopImmediatePropagation();
		onGone();
	});
}

/**
 * Adds the entry; `onGone` runs when it is gone, by the browser's "back" or
 * by `leaveBackEntry`. The index is the router's count of entries, kept right
 * for a page reloaded while on this one.
 */
export function addBackEntry(onGone: () => void): void {
	const page = window.history.state;
	current = { pageKey: page?.__TSR_key, onGone, leaving: false };
	const state = { ...page, [MARK]: true, __TSR_index: (page?.__TSR_index ?? 0) + 1 };
	History.prototype.pushState.call(window.history, state, "");
}

/**
 * Goes back over the entry, so that none is left behind; `onGone` follows.
 * False when there is none to leave (another navigation took its place).
 */
export function leaveBackEntry(): boolean {
	if (current === null || window.history.state?.[MARK] !== true) return false;
	if (!current.leaving) window.history.back();
	current.leaving = true;
	return true;
}

/** Forgets `onGone`: whoever added the entry is no longer on the page. */
export function dropBackEntry(): void {
	current = null;
}
