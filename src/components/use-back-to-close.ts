import { type MouseEvent, useEffect, useRef, useState } from "react";
import { addBackEntry, dropBackEntry, leaveBackEntry } from "../lib/back-entry.ts";

/** A click that opens the link in this tab, and not in a new one or a download. */
function isPlainClick(event: MouseEvent): boolean {
	return (
		event.button === 0 &&
		!(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
	);
}

/**
 * The open state of a sheet that the browser's "back" closes, with the page
 * staying as it is. While open, the sheet has a history entry of its own
 * (`lib/back-entry.ts`), and every way of closing it (Escape, a tap outside,
 * the X) goes back over that entry. A link pressed inside waits for the entry
 * to be gone and is pressed again, so its screen comes right after the page
 * in the history.
 *
 * Example: `const { open, onOpenChange, onClickCapture } = useBackToClose();`
 * with the last one on an element around the sheet's links.
 */
export function useBackToClose(): {
	open: boolean;
	/** Asked to close: on its way out, even while still drawn. */
	closing: boolean;
	onOpenChange: (open: boolean) => void;
	onClickCapture: (event: MouseEvent) => void;
} {
	const [open, setOpen] = useState(false);
	const [closing, setClosing] = useState(false);
	const pressed = useRef<HTMLAnchorElement | null>(null);

	useEffect(() => {
		if (open) return dropBackEntry;
	}, [open]);

	function onGone(): void {
		const link = pressed.current;
		pressed.current = null;
		// The link closes the sheet itself, as a plain press would.
		if (link) link.click();
		else setOpen(false);
	}

	/** Starts going back over the sheet's entry; false when there is none. */
	function leaveEntry(): boolean {
		const isLeaving = leaveBackEntry();
		if (isLeaving) setClosing(true);
		return isLeaving;
	}

	return {
		open,
		closing: closing || !open,
		onOpenChange: (next) => {
			if (next) {
				addBackEntry(onGone);
				setClosing(false);
				setOpen(true);
			} else if (!leaveEntry()) setOpen(false);
		},
		onClickCapture: (event) => {
			const link = event.target instanceof Element ? event.target.closest("a") : null;
			if (!link || !isPlainClick(event) || !leaveEntry()) return;
			event.preventDefault();
			event.stopPropagation();
			pressed.current = link;
		},
	};
}
