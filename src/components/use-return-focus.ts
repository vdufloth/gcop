import { useRef } from "react";

/**
 * Who opened each open dialog, by its content element: a dialog opened from
 * inside another one (an "Excluir…" exit) can then fall back to the button
 * that opened the first, once the first is gone.
 */
const openersOf = new WeakMap<Element, HTMLElement[]>();

const DIALOG = '[role="dialog"], [role="alertdialog"]';

/** The element focused now and, when it sits in a dialog, that dialog's openers. */
function openerChain(): HTMLElement[] {
	const active = document.activeElement;
	if (!(active instanceof HTMLElement) || active === document.body) return [];
	const dialog = active.closest(DIALOG);
	return [active, ...((dialog && openersOf.get(dialog)) || [])];
}

/** Whether focus can go back to `element`: still on the page, shown, enabled. */
function canTakeFocus(element: HTMLElement): boolean {
	if (!element.isConnected || element.closest("[inert]")) return false;
	if ((element as HTMLButtonElement).disabled) return false;
	return element.getClientRects().length > 0;
}

/** The titled block an opener is in, read while it is still on the page. */
function blockOf(openers: HTMLElement[]): Element | null {
	const inPage = openers.find((opener) => opener.closest("main"));
	return inPage?.closest('section, [role="region"]') ?? null;
}

/**
 * Where focus goes when the opener is gone (a row that left its list): the
 * title of the block it was in or, without one, the page's title or the main
 * area. They are made focusable by script only (`tabindex="-1"`), never
 * reachable with Tab, and the page does not scroll: it stays on what the
 * person was looking at.
 */
function focusNearestTitle(block: Element | null): void {
	const title = block?.isConnected
		? block.querySelector<HTMLElement>("h1, h2, h3")
		: null;
	const target =
		title ??
		document.querySelector<HTMLElement>("main h1") ??
		document.querySelector<HTMLElement>("main");
	if (!target) return;
	if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
	target.focus({ preventScroll: true });
}

/** How long a returned focus is watched for its element leaving the page. */
const WATCH_MS = 2000;

/**
 * Focuses the opener and, if the screen removes it right after (the dialog
 * closed before the list re-rendered without the deleted row), moves focus
 * to the nearest title instead of leaving it on the `<body>`.
 */
function focusAndWatch(opener: HTMLElement, block: Element | null): void {
	opener.focus();
	const watcher = new MutationObserver(() => {
		if (opener.isConnected) return;
		watcher.disconnect();
		const active = document.activeElement;
		if (active === null || active === document.body) focusNearestTitle(block);
	});
	watcher.observe(document.body, { childList: true, subtree: true });
	setTimeout(() => watcher.disconnect(), WATCH_MS);
}

/**
 * Focus for a dialog, sheet or popover that is opened by state (`open`)
 * rather than by its own trigger: Radix gives focus back only to a
 * `DialogTrigger`, and otherwise leaves it on the `<body>` (a keyboard or
 * screen reader user is then thrown to the top of the page). This remembers
 * what had focus when the dialog opened and returns there when it closes
 * (Escape, Cancelar, the X, after saving). When that element is gone, it
 * tries the opener of the dialog it was in, then the title of the block the
 * element was in or the page's, without scrolling (also when the element
 * leaves the page just after: a deleted row).
 *
 * Spread the handlers on the Radix content element.
 *
 * Example: `const returnFocus = useReturnFocus(); <DialogContent {...returnFocus}>`.
 */
export function useReturnFocus(): {
	onOpenAutoFocus: (event: Event) => void;
	onCloseAutoFocus: (event: Event) => void;
} {
	const openers = useRef<HTMLElement[]>([]);
	const block = useRef<Element | null>(null);
	const content = useRef<Element | null>(null);
	return {
		onOpenAutoFocus: (event) => {
			openers.current = openerChain();
			block.current = blockOf(openers.current);
			content.current = event.target instanceof Element ? event.target : null;
			if (content.current) openersOf.set(content.current, openers.current);
		},
		onCloseAutoFocus: (event) => {
			event.preventDefault();
			const active = document.activeElement;
			// Another dialog opened as this one closed (an exit): it keeps the focus.
			const other = active instanceof Element ? active.closest(DIALOG) : null;
			if (other && other !== content.current && other.isConnected) return;
			const opener = openers.current.find(canTakeFocus);
			if (opener) focusAndWatch(opener, block.current);
			else focusNearestTitle(block.current);
		},
	};
}
