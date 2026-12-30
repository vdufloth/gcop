/** As much of a mouse event, React's or the browser's, as tells how the link opens. */
type Click = Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">;

/** A click that opens the link in this tab, and not in a new one or a download. */
export function isPlainClick(event: Click): boolean {
	return (
		event.button === 0 &&
		!(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
	);
}
