import { useEffect } from "react";
import { coverToasts } from "../lib/toasts.ts";

/**
 * Keeps the notices off the screen while something that covers the page is
 * open: they would sit on its buttons (`lib/toasts.ts`).
 *
 * Example: `useToastsAway(open)` in a dialog.
 */
export function useToastsAway(open: boolean): void {
	useEffect(() => (open ? coverToasts() : undefined), [open]);
}
