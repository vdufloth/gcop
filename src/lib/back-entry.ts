import type { RouterHistory } from "@tanstack/react-router";
import { type BackStack, createBackStack, type LayerCalls } from "./back-stack.ts";
import { watchRefusedMoves } from "./refused-moves.ts";

/*
 * History entries of their own for what is open over the page (a sheet of the
 * bottom bar, a dialog), so that the browser's "back" closes it and the page
 * stays. The rules are in `back-stack.ts`; here is the browser's side.
 *
 * The router must know nothing about them: told of an entry, it would load the
 * screen again and ask about an unsaved form. So they are made with the
 * browser's own `pushState`, not the one the router puts in its place, and
 * the "back" over them is stopped before the router's listener. Listeners on
 * `window` run in the order they were added (the capture phase does not come
 * first there), hence `watchBackEntries` before the router's history exists.
 *
 * An entry keeps the page's address and state, plus how deep it is: never
 * anything of the form or of the patient.
 */

/** In `history.state`: how many things are open over the page (1, 2…). */
const MARK = "gcopBackEntry";

let stack: BackStack | null = null;

function unmarked<State>(state: State): State {
	const { [MARK]: _mark, ...rest } = { ...state } as State & { [MARK]?: number };
	return rest as State;
}

/** Call once, before the router's history is created. Does nothing on the server. */
export function watchBackEntries(): void {
	if (typeof window === "undefined") return;
	window.addEventListener("popstate", (event) => {
		if (stack?.popped()) event.stopImmediatePropagation();
	});
}

/**
 * Makes the moves of the router wait until no entry is left over the page.
 * Changes `history` and answers it, before the router uses it. A page reloaded
 * with something open is on an entry of it: it goes back to the page's own.
 *
 * Example: `const history = keepBackEntries(createBrowserHistory())`.
 */
export function keepBackEntries(history: RouterHistory): RouterHistory {
	history.location.state = unmarked(history.location.state);
	const made = createBackStack({
		here: () => ({
			index: window.history.state?.__TSR_index ?? 0,
			depth: window.history.state?.[MARK] ?? 0,
		}),
		shown: () => history.location.state.__TSR_index ?? 0,
		push: (depth) => {
			const state = { ...window.history.state, [MARK]: depth };
			History.prototype.pushState.call(window.history, state, "");
		},
		go: (delta) => window.history.go(delta),
	});
	stack = made;

	const { push, replace, go, back, forward } = history;
	history.push = (path, state, options) =>
		made.move(() => push(path, unmarked(state), options));
	history.replace = (path, state, options) =>
		made.move(() => replace(path, unmarked(state), options));
	history.go = (delta, options) => made.move(() => go(delta, options));
	history.back = (options) => made.move(() => back(options));
	history.forward = (options) => made.move(() => forward(options));
	history.subscribe(made.moved);
	watchRefusedMoves(made.refused);
	made.settle();
	return history;
}

/** The router's screen is there: what is still open over it has its entries again. */
export function releaseBackEntries(): void {
	stack?.release();
}

/**
 * Something opened over the page, on top of whatever is open: "back" calls
 * `onBack`, which closes it and answers true, or false to stay. Answers what to
 * call when it is closed, in any way. `onLeft`: the person went to another page
 * by the browser's buttons, and it is still open there.
 *
 * Example: `useEffect(() => (open ? openOverPage({ onBack }) : undefined), [open])`.
 */
export function openOverPage(calls: LayerCalls): () => void {
	return stack?.open(calls) ?? (() => undefined);
}

/**
 * Runs `leave`, which loads another page (the login), once no entry is left
 * over this one: "back" from there finds the page, not a step to nothing.
 */
export function leavePage(leave: () => void): void {
	if (stack) stack.move(leave);
	else leave();
}
