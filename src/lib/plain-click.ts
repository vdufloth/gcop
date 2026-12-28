import type { MouseEvent } from "react";

/** A click that opens the link in this tab, and not in a new one or a download. */
export function isPlainClick(event: MouseEvent): boolean {
	return (
		event.button === 0 &&
		!(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
	);
}
