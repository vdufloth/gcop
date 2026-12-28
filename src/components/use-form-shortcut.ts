import { useMatch, useRouterState } from "@tanstack/react-router";
import { useState } from "react";

/**
 * `?new=true` of a list's address, which opens its form for a new record;
 * undefined for anything else, so the parameter is left out of the address.
 *
 * Example: `newFromSearch({ new: "true" })` → `true`.
 */
export function newFromSearch(search: Record<string, unknown>): true | undefined {
	return search.new === true || search.new === "true" || undefined;
}

/**
 * Whether the address asks this screen for its new-record form. It reads the
 * address being opened, not the screen's own search, which only changes once
 * the server answered: on a slow connection, closing the form and asking for
 * it again would otherwise look like one single request.
 *
 * Example: `const newRequested = useNewRequested()` in a route's component.
 */
export function useNewRequested(): boolean {
	const screen = useMatch({ strict: false, select: (match) => match.pathname });
	return useRouterState({
		select: ({ location }) =>
			samePath(location.pathname, screen) && newFromSearch(location.search) === true,
	});
}

/** A list's own address may come with a slash at the end. */
function samePath(one: string, other: string): boolean {
	return one.replace(/\/$/, "") === other.replace(/\/$/, "");
}

/**
 * Opens a form when it is requested: on arriving with `?new=true` and also
 * when the parameter shows up with the screen already open (the "+" of the
 * bottom bar). The screen drops the parameter when the form closes, which
 * makes the next request a new one.
 *
 * Example: `useFormShortcut(newRequested, () => setCreating(true))`.
 */
export function useFormShortcut(requested: boolean, open: () => void): void {
	const [answered, setAnswered] = useState(false);
	if (requested === answered) return;
	// While rendering, not in an effect: the form is there in the same paint.
	setAnswered(requested);
	if (requested) open();
}
