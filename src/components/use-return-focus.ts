import { useRef } from "react";
import { focusDialogStart } from "../lib/dialog-start.ts";
import { focusNearestTitle, isFocusLost, WATCH_MS } from "../lib/keep-place.ts";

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

/** On the thing of a `FOCUS_HOME` block that takes the focus before the others. */
export const FOCUS_FIRST = { "data-focus-first": "" };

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
	const inside = (selector: string) =>
		home?.isConnected ? [...home.querySelectorAll<HTMLElement>(selector)] : [];
	const first = `[${Object.keys(FOCUS_FIRST)[0]}]`;
	const stand = [...inside(first), ...inside(FOCUSABLE)].find(canTakeFocus);
	const outer = openers.find(canTakeFocus);
	if (stand) stand.focus();
	else if (dialog instanceof HTMLElement && canTakeFocus(dialog)) {
		focusDialogStart(dialog);
	} else if (outer) outer.focus();
	else focusNearestTitle(block);
}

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
		if (isFocusLost()) focusElsewhere();
	});
	watcher.observe(document.body, { childList: true, subtree: true });
	setTimeout(() => watcher.disconnect(), WATCH_MS);
}

/** How an open dialog was reached, and its element. */
interface Start {
	openers: HTMLElement[];
	around: Around;
	content: Element | null;
}

const NOWHERE: Around = { home: null, dialog: null, block: null };

/** The dialogs that opened and did not give the focus back yet. */
const opened = new Set<Start>();

/**
 * Who opened the dialog of `content`. One that takes the place of another in
 * the same instant (the form swapped by "Outra receita", an exit) finds the
 * button that was pressed gone with the first dialog, and the focus nowhere: it
 * goes back to where the first one came from.
 */
function startOf(content: Element | null): Start {
	const openers = openerChain();
	if (openers.length > 0) return { openers, around: aroundOf(openers), content };
	const replaced = [...opened].reverse().find((each) => !each.content?.isConnected);
	return {
		openers: replaced?.openers ?? [],
		around: replaced?.around ?? NOWHERE,
		content,
	};
}

interface ReturnFocus {
	handlers: {
		onOpenAutoFocus: (event: Event) => void;
		onCloseAutoFocus: (event: Event) => void;
	};
	forget: () => void;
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
 * Spread the handlers on the Radix content element. One whose own trigger takes
 * the focus back (`BottomSheet`) calls `forget` as it closes instead.
 *
 * Example: `const { handlers } = useReturnFocus(); <DialogContent {...handlers}>`.
 */
export function useReturnFocus(): ReturnFocus {
	const start = useRef<Start>({ openers: [], around: NOWHERE, content: null });
	const forget = () => void opened.delete(start.current);
	const handlers: ReturnFocus["handlers"] = {
		onOpenAutoFocus: (event) => {
			const content = event.target instanceof Element ? event.target : null;
			start.current = startOf(content);
			opened.add(start.current);
			if (content) openersOf.set(content, start.current.openers);
		},
		onCloseAutoFocus: (event) => {
			event.preventDefault();
			const { openers, around, content } = start.current;
			forget();
			const active = document.activeElement;
			// Another dialog opened as this one closed (an exit): it keeps the focus.
			const other = active instanceof Element ? active.closest(DIALOG) : null;
			if (other && other !== content && other.isConnected) return;
			const [opener] = openers;
			const elsewhere = () => focusNear(around, openers);
			if (opener && canTakeFocus(opener)) focusAndWatch(opener, elsewhere);
			else elsewhere();
		},
	};
	return { handlers, forget };
}
