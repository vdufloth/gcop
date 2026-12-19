import { useBlocker } from "@tanstack/react-router";
import { useRef } from "react";

/**
 * Keeps a form page from losing what was typed: while `dirty`, leaving by a
 * link, the back button, a reload or closing the tab asks first. Call the
 * returned function right before the navigation that follows a successful
 * save, so that one goes through.
 *
 * Example: `const release = useDirtyGuard(dirty); ... release(); await navigate(...)`.
 */
export function useDirtyGuard(dirty: boolean): () => void {
	const released = useRef(false);
	const guarding = () => dirty && !released.current;
	useBlocker({
		shouldBlockFn: () =>
			guarding() && !window.confirm("Descartar as alterações deste formulário?"),
		enableBeforeUnload: guarding,
	});
	return () => {
		released.current = true;
	};
}
