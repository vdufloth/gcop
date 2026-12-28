import { useRef } from "react";
import { focusDialogStart } from "../lib/dialog-start.ts";

/**
 * Who opened each open dialog, by its content element: a dialog opened from
 * inside another one (an "Excluir…" exit) can then fall back to the button
 * that opened the first, once the first is gone.
 */
const openersOf = new WeakMap<Element, HTMLElement[]>();

const DIALOG = '[role="dialog"], [role="alertdialog"]';

/**
 * Spread on a block that swaps what it holds while a dialog opened from inside
 * it is open (a picker, once the new patient is chosen): with the opener gone,
 * the focus goes to the first thing of the block that takes it.
 */
export const FOCUS_HOME = { "data-focus-home": "" };

const FOCUSABLE = "button, input, select, textarea, a[href]";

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

/** What an opener was in, read while it is still on the page. */
interface Around {
	home: Element | null;
	dialog: Element | null;
	block: Element | null;
}

function aroundOf(openers: HTMLElement[]): Around {
	const [opener] = openers;
	return {
		home: opener?.closest(`[${Object.keys(FOCUS_HOME)[0]}]`) ?? null,
		dialog: opener?.closest(DIALOG) ?? null,
		block: blockOf(openers),
	};
}

/**
 * Where the focus goes when the opener itself is gone, the nearest first: its
 * block that swapped faces, the dialog it was in (still open), the opener of
 * that one, a title.
 */
function focusNear({ home, dialog, block }: Around, openers: HTMLElement[]): void {
	const stand = home?.isConnected
		? [...home.querySelectorAll<HTMLElement>(FOCUSABLE)].find(canTakeFocus)
		: undefined;
	const outer = openers.find(canTakeFocus);
	if (stand) stand.focus();
	else if (dialog instanceof HTMLElement && canTakeFocus(dialog)) {
		focusDialogStart(dialog);
	} else if (outer) outer.focus();
	else focusNearestTitle(block);
}

/** How long a returned focus is watched for its element leaving the page. */
const WATCH_MS = 2000;

/**
 * Focuses the opener and, if the screen removes it right after (the dialog
 * closed before the list re-rendered without the deleted row), moves focus
 * near where it was instead of leaving it on the `<body>`.
 */
function focusAndWatch(opener: HTMLElement, focusElsewhere: () => void): void {
	opener.focus();
	const watcher = new MutationObserver(() => {
		if (opener.isConnected) return;
		watcher.disconnect();
		const active = document.activeElement;
		if (active === null || active === document.body) focusElsewhere();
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
 * (Escape, Cancelar, the X, after saving). When that element is gone, it goes
 * near it (`focusNear`), at worst to the title of the block the element was in
 * or the page's, without scrolling (also when the element leaves the page just
 * after: a deleted row).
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
	const around = useRef<Around>({ home: null, dialog: null, block: null });
	const content = useRef<Element | null>(null);
	return {
		onOpenAutoFocus: (event) => {
			openers.current = openerChain();
			around.current = aroundOf(openers.current);
			content.current = event.target instanceof Element ? event.target : null;
			if (content.current) openersOf.set(content.current, openers.current);
		},
		onCloseAutoFocus: (event) => {
			event.preventDefault();
			const active = document.activeElement;
			// Another dialog opened as this one closed (an exit): it keeps the focus.
			const other = active instanceof Element ? active.closest(DIALOG) : null;
			if (other && other !== content.current && other.isConnected) return;
			const [opener] = openers.current;
			const elsewhere = () => focusNear(around.current, openers.current);
			if (opener && canTakeFocus(opener)) focusAndWatch(opener, elsewhere);
			else elsewhere();
		},
	};
}
