import type { RouterHistory } from "@tanstack/react-router";

const watchers = new Set<() => void>();

/**
 * Calls `watcher` whenever a navigation is refused, by the person or by a form:
 * the promise of `navigate` then never settles. Answers how to stop.
 *
 * Example: `useEffect(() => watchRefusedMoves(() => moves.forget()), [moves])`.
 */
export function watchRefusedMoves(watcher: () => void): () => void {
	watchers.add(watcher);
	return () => {
		watchers.delete(watcher);
	};
}

/**
 * Tells `watchRefusedMoves` of the refusals of this history. Changes `history`
 * and answers it, before any form blocks it.
 *
 * Example: `createRouter({ history: tellRefusedMoves(createBrowserHistory()) })`.
 */
export function tellRefusedMoves<History extends Pick<RouterHistory, "block">>(
	history: History,
): History {
	const block = history.block;
	history.block = (blocker) =>
		block({
			...blocker,
			blockerFn: async (move) => {
				const isRefused = await blocker.blockerFn(move);
				if (isRefused) for (const watcher of watchers) watcher();
				return isRefused;
			},
		});
	return history;
}

/**
 * Keeps the router still when the person refuses to leave a form by the
 * browser's "back" ("Descartar as alterações…" → "Cancelar"). The history puts
 * the address back, but also announces a move, to the page already shown, and
 * the router would load it again: with the session over, that load goes to the
 * login page and takes along what the person had just chosen to keep.
 *
 * Changes `history` and answers it, before the router subscribes to it.
 *
 * Example: `createRouter({ history: ignoreRefusedMoves(createBrowserHistory()) })`.
 */
export function ignoreRefusedMoves<History extends Pick<RouterHistory, "subscribe">>(
	history: History & Pick<RouterHistory, "location">,
): History {
	const subscribe = history.subscribe;
	history.subscribe = (listener) => {
		let shown = history.location;
		return subscribe((change) => {
			const isWritten =
				change.action.type === "PUSH" || change.action.type === "REPLACE";
			// A move that happened brings a location of its own, even back to the
			// same address; a refused one, the very object that was there.
			if (!isWritten && change.location === shown) return;
			shown = change.location;
			listener(change);
		});
	};
	return history;
}
