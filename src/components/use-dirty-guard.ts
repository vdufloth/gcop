import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { isSigningIn } from "../lib/session-gate.ts";
import { isInputDiscarded, registerUnsaved } from "../lib/unsaved-input.ts";

/**
 * Keeps a form page from losing what was typed: while `dirty`, leaving by a
 * link, the back button, a reload or closing the tab asks first. Call the
 * returned function right before a navigation that is wanted (the save went
 * well, the person chose to throw the form away), so that one goes through.
 *
 * `paused`: a save is on its way and whatever it does next (often leaving) is
 * wanted. If the session turns out to have ended, the guard is on again while
 * the person is asked to sign in.
 *
 * Example: `const release = useDirtyGuard(dirty); ... release(); await navigate(...)`.
 */
export function useDirtyGuard(dirty: boolean, { paused = false } = {}): () => void {
	const released = useRef(false);
	// What is so now, not when a navigation began: it asks each form in turn, and
	// this one may have been closed meanwhile.
	const latest = useRef({ dirty, paused });
	latest.current = { dirty, paused };
	const guarding = () =>
		latest.current.dirty &&
		!released.current &&
		!isInputDiscarded() &&
		(!latest.current.paused || isSigningIn());
	useBlocker({
		shouldBlockFn: () => guarding() && !confirmDiscard(),
		enableBeforeUnload: guarding,
	});
	useUnsavedInput(dirty);
	// Something typed from here on (the next opening of a dialog) is guarded again.
	// biome-ignore lint/correctness/useExhaustiveDependencies: each time it becomes dirty or clean
	useEffect(() => {
		released.current = false;
	}, [dirty]);
	return () => {
		released.current = true;
	};
}

/**
 * Asks whether what was typed may be lost; `true` when it may. `useDirtyGuard`
 * asks it before a navigation; by itself, for a control that takes the form off
 * the screen before it navigates (the areas of Configurações).
 *
 * Example: `if (editing && !confirmDiscard()) return;`.
 */
export function confirmDiscard(): boolean {
	return window.confirm("Descartar as alterações deste formulário?");
}

/**
 * Says that the form holds something typed, for the question asked before the
 * login page replaces this one (`components/sign-in-again.tsx`). Part of
 * `useDirtyGuard`; alone, for a form that does not ask when it is left.
 */
export function useUnsavedInput(dirty: boolean): void {
	useEffect(() => (dirty ? registerUnsaved(() => true) : undefined), [dirty]);
}
