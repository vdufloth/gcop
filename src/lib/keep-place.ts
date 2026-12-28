/*
 * Where the keyboard focus goes when what had it leaves the screen after a
 * change made without a dialog (the row of an invoice just issued). Dialogs have
 * `useReturnFocus`, which ends in the same places.
 */

/** Focuses something that is not reachable with Tab (a title, a row). */
function focusByScript(element: HTMLElement, options?: FocusOptions): void {
	if (element.tabIndex < 0 && !element.hasAttribute("tabindex")) {
		element.setAttribute("tabindex", "-1");
	}
	element.focus(options);
	// Leaving a notice, the toaster first gives the focus back to where it was
	// before, over this one: ask again.
	if (document.activeElement !== element) element.focus(options);
}

/** Whether nothing has the focus: the browser drops it on the `<body>`. */
export function isFocusLost(): boolean {
	const active = document.activeElement;
	return active === null || active === document.body;
}

/**
 * Focuses the title of `block` or, without one, the page's title or the main
 * area. They are made focusable by script only (`tabindex="-1"`), never
 * reachable with Tab, and the page does not scroll: it stays on what the
 * person was looking at.
 */
export function focusNearestTitle(block: Element | null): void {
	const title = block?.isConnected
		? block.querySelector<HTMLElement>("h1, h2, h3")
		: null;
	const target =
		title ??
		document.querySelector<HTMLElement>("main h1") ??
		document.querySelector<HTMLElement>("main");
	if (target) focusByScript(target, { preventScroll: true });
}

/** How long after a change its row may still leave the page. */
export const WATCH_MS = 2000;

/**
 * Remembers the row and the block of what has the focus now. If it leaves the
 * page, the focus goes to the row that took its place (the last one, when it was
 * the last) or, with no list left, to the block's title. The row itself, not a
 * button of it: a key pressed twice does nothing to the next record.
 *
 * A button of a notice has no place on the page: see `focusRecord`.
 *
 * Answers what to call once the change is over.
 *
 * Example: `const release = keepPlace(); try { await issue(); } finally { release(); }`.
 */
export function keepPlace(): () => void {
	const from = document.activeElement;
	if (!(from instanceof HTMLElement) || isFocusLost()) return () => undefined;
	if (from.closest("[data-sonner-toaster]")) return () => undefined;
	const block = from.closest('section, [role="region"]');
	const row = from.closest("li, tr");
	const list = row?.parentElement ?? null;
	const index = row && list ? [...list.children].indexOf(row) : -1;

	const watcher = new MutationObserver(() => {
		if (from.isConnected) return;
		watcher.disconnect();
		if (!isFocusLost()) return;
		const rows = list?.isConnected ? [...list.children] : [];
		const next = rows[Math.min(index, rows.length - 1)];
		if (next instanceof HTMLElement) focusByScript(next, { preventScroll: true });
		else focusNearestTitle(block);
	});
	watcher.observe(document.body, { childList: true, subtree: true });
	return () => void setTimeout(() => watcher.disconnect(), WATCH_MS);
}

/** Where someone is in the middle of something. */
const IN_USE = 'input, select, textarea, [role="dialog"], [role="alertdialog"]';

/** Spread on the row (or button) of a record that "Desfazer" may bring back. */
export function recordMark(id: string): { "data-record": string } {
	return { "data-record": id };
}

/**
 * After "Desfazer", whose notice goes away with the focus: takes it to the
 * record that came back (or stayed as it was, when undoing failed), or to the
 * page's title when it is not on the screen. Whoever already went on to a field
 * or a dialog is left there.
 *
 * Example: `await saved("Desfeito."); focusRecord(followUp.id)`.
 */
export function focusRecord(id: string): void {
	afterRender(() => {
		if (document.activeElement?.closest(IN_USE)) return;
		const marked = document.querySelectorAll<HTMLElement>(
			`[data-record="${CSS.escape(id)}"]`,
		);
		const seen = [...marked].find((each) => each.getClientRects().length > 0);
		if (seen) focusByScript(seen);
		else focusNearestTitle(null);
	});
}

const ROW = "li, tbody tr";

/** The last row on the screen before `end`, of the list that ends there. */
export function lastRowBefore(end: Element): HTMLElement | undefined {
	const rows = [...(end.parentElement?.querySelectorAll<HTMLElement>(ROW) ?? [])];
	return rows
		.reverse()
		.find(
			(row) =>
				row.getClientRects().length > 0 &&
				!row.parentElement?.closest(ROW) &&
				(row.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
		);
}

/** Once drawn, focuses the row that came after `row`, if the focus was lost. */
export function focusRowAfter(row: HTMLElement): void {
	afterRender(() => {
		if (!isFocusLost() || !row.isConnected) return;
		const next = row.nextElementSibling;
		focusByScript(next instanceof HTMLElement ? next : row, { preventScroll: true });
	});
}

/** Two frames: the fresh data is drawn by then. */
export function afterRender(work: () => void): void {
	requestAnimationFrame(() => requestAnimationFrame(work));
}
