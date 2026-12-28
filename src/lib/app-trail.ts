import type { RouterHistory } from "@tanstack/react-router";

/*
 * The addresses this tab went through since the page loaded, in the order of
 * the browser's history, which itself cannot be read. It tells whether "back"
 * leads to a given screen. In memory only, by the router's index of the entry;
 * after a reload it is empty, and nobody claims to know what comes before.
 */

type Location = RouterHistory["location"];

/** The part of an address a screen is told by. */
export interface TrailPlace {
	pathname: string;
	search: string;
}

const trail = new Map<number, TrailPlace>();
let here = 0;

function note(location: Location, isNew: boolean): void {
	here = location.state.__TSR_index ?? 0;
	// A new entry throws away the ones that were ahead.
	if (isNew) {
		for (const index of trail.keys()) if (index > here) trail.delete(index);
	}
	trail.set(here, { pathname: samePlace(location.pathname), search: location.search });
}

/** An address may come with a slash at the end. */
function samePlace(pathname: string): string {
	return pathname.replace(/(.)\/$/, "$1");
}

/** Follows the history of the page. Call once, in the browser. */
export function watchTrail(
	history: Pick<RouterHistory, "location" | "subscribe">,
): void {
	trail.clear();
	note(history.location, false);
	history.subscribe(({ location, action }) => note(location, action.type === "PUSH"));
}

/**
 * How many steps back the screen before this one is, when it is the one at
 * `pathname` (and `accepts` its search); 0 when it is another, or not known.
 * The entries of this same screen (a patient's tabs) are stepped over.
 *
 * Example: on an appointment opened from its list,
 * `stepsBackTo("/exemplo/atendimentos")` → `1`.
 */
export function stepsBackTo(
	pathname: string,
	accepts: (search: URLSearchParams) => boolean = () => true,
): number {
	const current = trail.get(here)?.pathname;
	let index = here - 1;
	while (index >= 0 && trail.get(index)?.pathname === current) index -= 1;
	const before = trail.get(index);
	if (before === undefined || before.pathname !== samePlace(pathname)) return 0;
	return accepts(new URLSearchParams(before.search)) ? here - index : 0;
}
