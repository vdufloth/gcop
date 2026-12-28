import { useMatch, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { entryOf, rememberAt, rememberedAt } from "../lib/entry-memory.ts";

/**
 * Keeps `value` for the history entry on screen when the person moves to
 * another one, at the very moment the router notes the scroll position.
 *
 * Example: `useRememberOnLeave("rows", shown)`.
 */
export function useRememberOnLeave(slot: string, value: unknown): void {
	const router = useRouter();
	const latest = useRef(value);
	latest.current = value;
	useEffect(
		() =>
			router.subscribe("onBeforeLoad", ({ fromLocation, toLocation }) => {
				if (!fromLocation) return;
				const left = entryOf(fromLocation);
				// The same entry: only its data is being loaded again.
				if (left !== entryOf(toLocation)) rememberAt(left, slot, latest.current);
			}),
		[router, slot],
	);
}

/** What a screen remembers, and the entry it was on when it did. */
interface EntryState<Value> {
	/** The screen drawn: its match and its search. */
	screen: string;
	/** Its place in the history. */
	index: number;
	value: Value;
}

/**
 * A `useState` that "back" finds as it was left, for what must not go to the
 * address (a name) or is not worth it. Moving to another entry of the same
 * screen brings what that one had, together with its data; a new entry (the
 * next month) goes on with the present value. `slot` names it within the screen.
 *
 * Example: `const [name, setName] = useEntryState("name", "")`.
 */
export function useEntryState<Value>(
	slot: string,
	initial: Value,
): [Value, (value: Value) => void] {
	const router = useRouter();
	// The match changes when the new data is drawn, not when it is asked for.
	const screen = useMatch({
		strict: false,
		select: (match) => `${match.id} ${JSON.stringify(match.search)}`,
	});
	const entered = (from: EntryState<Value> | null): EntryState<Value> => {
		const { latestLocation } = router;
		const index = latestLocation.state.__TSR_index ?? 0;
		const kept = rememberedAt(entryOf(latestLocation), slot) as Value | undefined;
		const isAhead = from !== null && index >= from.index;
		return { screen, index, value: kept ?? (isAhead ? from.value : initial) };
	};
	const [stored, setState] = useState(() => entered(null));
	const state = stored.screen === screen ? stored : entered(stored);
	// While rendering, not in an effect: the rows are right in the first paint,
	// and the router restores the scroll position over them.
	if (state !== stored) setState(state);
	useRememberOnLeave(slot, state.value);
	return [state.value, (value) => setState((current) => ({ ...current, value }))];
}
