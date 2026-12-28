import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { isSigningIn } from "../lib/session-gate.ts";
import { isInputDiscarded, registerUnsaved } from "../lib/unsaved-input.ts";

/**
 * Keeps a form page from losing what was typed: while `dirty`, leaving by a
 * link, the back button, a reload or closing the tab asks first. Call the
 * returned function right before the navigation that follows a successful
 * save, so that one goes through.
 *
 * `paused`: a save is on its way and whatever it does next (often leaving) is
 * wanted. If the session turns out to have ended, the guard is on again while
 * the person is asked to sign in.
 *
 * Example: `const release = useDirtyGuard(dirty); ... release(); await navigate(...)`.
 */
export function useDirtyGuard(dirty: boolean, { paused = false } = {}): () => void {
	const released = useRef(false);
	const guarding = () =>
		dirty && !released.current && !isInputDiscarded() && (!paused || isSigningIn());
	useBlocker({
		shouldBlockFn: () =>
			guarding() && !window.confirm("Descartar as alterações deste formulário?"),
		enableBeforeUnload: guarding,
	});
	useUnsavedInput(dirty);
	return () => {
		released.current = true;
	};
}

/**
 * Says that the form holds something typed, for the question asked before the
 * login page replaces this one (`components/sign-in-again.tsx`). Part of
 * `useDirtyGuard`; alone, for a form that does not ask when it is left.
 */
export function useUnsavedInput(dirty: boolean): void {
	useEffect(() => (dirty ? registerUnsaved(() => true) : undefined), [dirty]);
}
