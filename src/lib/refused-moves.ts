import type { RouterHistory } from "@tanstack/react-router";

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
