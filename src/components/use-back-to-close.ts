import { useRouterState } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef } from "react";
import { openOverPage } from "../lib/back-entry.ts";

/**
 * While `open`, the browser's "back" goes to what is open instead of to the
 * page behind it: `onBack` closes it and answers true, or false to stay as it
 * is. Closed in any other way, no step is left in the history
 * (`lib/back-stack.ts`). Of several things open, "back" goes to the last one.
 * `onLeft`: still open after the person went several steps away, to another page.
 *
 * Example: `useBackToClose(open, () => { close(); return true; })`.
 */
export function useBackToClose(
	open: boolean,
	onBack: () => boolean,
	onLeft?: () => void,
): void {
	const latest = useRef({ onBack, onLeft });
	latest.current = { onBack, onLeft };
	// Before the paint: what goes away with its screen is gone by the time the
	// router says that the new one is there.
	useLayoutEffect(() => {
		if (!open) return;
		return openOverPage({
			onBack: () => latest.current.onBack(),
			onLeft: () => latest.current.onLeft?.(),
		});
	}, [open]);
}

/**
 * `useBackToClose` for what only has to close, with nothing to ask, and is part
 * of the layout (the sheets, the account menu): it also closes as soon as
 * another entry of the history is shown, which it would otherwise stay over.
 *
 * Example: `useBackCloses(open, () => setOpen(false))`.
 */
export function useBackCloses(open: boolean, close: () => void): void {
	useBackToClose(open, () => {
		close();
		return true;
	});
	const entry = useRouterState({ select: ({ location }) => location.state.__TSR_key });
	// biome-ignore lint/correctness/useExhaustiveDependencies: when another entry is shown
	useEffect(close, [entry]);
}
