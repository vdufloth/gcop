/*
 * What is open over the page (sheets, dialogs, a question over a dialog), and
 * the browser's history entries that make its "back" close them one at a time,
 * the top one first. `back-entry.ts` ties this to the browser and the router.
 *
 * Each open layer has one entry after the page's own, told only by its depth
 * (1, 2…). They are always the last entries of the history: the router moves
 * only after they are gone, so no step is left behind. Whatever changes (a
 * layer opens or closes, a "back" is refused, the page is reloaded over an
 * entry), `settle` brings the history to one entry per layer again.
 */

/** Where the browser is: the router's index of the page, and how far over it. */
export interface Place {
	index: number;
	depth: number;
}

/** The browser's history, as much of it as this needs. */
export interface Entries {
	here: () => Place;
	/** The index of the page the router shows; another one while it moves. */
	shown: () => number;
	/** Adds an entry over the page, at once. */
	push: (depth: number) => void;
	/** Goes over entries that exist; `popped` is called on arriving. */
	go: (delta: number) => void;
}

/** What the browser's "back" does to something open over the page. */
export interface LayerCalls {
	/** "Back" was pressed: closes it and answers true, or stays and answers false. */
	onBack: () => boolean;
	/** The person went to another page, and it is still open there. */
	onLeft?: () => void;
}

/** Something open over the page. */
interface Layer extends LayerCalls {
	/** The router is moving: it may be gone with the page, and has no entry meanwhile. */
	isHeld: boolean;
	/**
	 * The person left its page by the browser's buttons. It never has an entry
	 * on the page they went to: that would throw away what is "forward", and the
	 * browser would skip that page, not touched yet, on the next "back".
	 */
	isLeft: boolean;
}

export interface BackStack {
	/** Something opened over the rest; the answer is called when it is closed. */
	open: (calls: LayerCalls) => () => void;
	/** Runs a move of the router once no entry is over the page. */
	move: (work: () => void) => void;
	/** The router went to another entry, or changed the present one. */
	moved: () => void;
	/** The screen of that move is there. */
	release: () => void;
	/** That move was refused: everything is as it was. */
	refused: () => void;
	/** The browser went to another entry; whether the router must not know. */
	popped: () => boolean;
	/** Brings the entries to what is open. */
	settle: () => void;
}

/** How long to wait for the browser to go over an entry before giving up on it. */
export const LOST_MS = 2000;

/** Example: `const stack = createBackStack(entries); const close = stack.open({ onBack })`. */
export function createBackStack(entries: Entries): BackStack {
	let layers: Layer[] = [];
	let waiting: (() => void)[] = [];
	let at = entries.here();
	/**
	 * Entries up to this depth are still ahead, for the layers that stayed open.
	 * Going forward to them is better than adding others: browsers skip, on
	 * "back", a page that adds entries without being touched.
	 */
	let ahead = at.depth;
	/** Set while the browser is on its way over entries, asked for here. */
	let travelling: ReturnType<typeof setTimeout> | undefined;

	const withEntry = () => layers.filter((layer) => !layer.isHeld);
	const settleSoon = () => queueMicrotask(settle);

	function travel(delta: number): void {
		travelling = setTimeout(() => {
			travelling = undefined;
			runWaiting();
		}, LOST_MS);
		entries.go(delta);
	}

	function remove(layer: Layer): void {
		layers = layers.filter((each) => each !== layer);
		ahead = Math.min(ahead, layers.length);
	}

	function runWaiting(): void {
		const works = waiting;
		waiting = [];
		for (const work of works) start(work);
	}

	function start(work: () => void): void {
		for (const layer of layers) layer.isHeld = true;
		work();
	}

	function settle(): void {
		if (travelling !== undefined) return;
		at = entries.here();
		const isAway = at.index !== entries.shown();
		if (at.depth > 0 && (isAway || waiting.length > 0)) travel(-at.depth);
		else if (waiting.length > 0) runWaiting();
		else if (!isAway) match(withEntry().length);
	}

	/** One entry for each of the `wanted` layers, from however many there are. */
	function match(wanted: number): void {
		const kept = Math.min(wanted, ahead);
		if (wanted < at.depth) travel(wanted - at.depth);
		else if (kept > at.depth) travel(kept - at.depth);
		else {
			for (let depth = at.depth + 1; depth <= wanted; depth += 1) {
				entries.push(depth);
				ahead = depth;
			}
			at = entries.here();
		}
	}

	/** Closes from the top until `depth` are left, or one of them stays. */
	function closeDownTo(depth: number): void {
		for (;;) {
			const open = withEntry();
			const top = open.at(-1);
			if (top === undefined || open.length <= depth || !top.onBack()) return;
			remove(top);
		}
	}

	return {
		settle,
		open(calls) {
			const layer: Layer = { ...calls, isHeld: false, isLeft: false };
			layers = [...layers, layer];
			settleSoon();
			return () => {
				remove(layer);
				settleSoon();
			};
		},
		move(work) {
			const isClear = travelling === undefined && waiting.length === 0;
			if (isClear && entries.here().depth === 0) return start(work);
			waiting.push(work);
			settle();
		},
		moved() {
			ahead = 0;
			settleSoon();
		},
		release() {
			for (const layer of layers) {
				if (layer.isLeft) layer.onLeft?.();
				else layer.isHeld = false;
			}
			settleSoon();
		},
		refused() {
			for (const layer of layers) {
				layer.isHeld = false;
				layer.isLeft = false;
			}
			settleSoon();
		},
		popped() {
			const was = at;
			const isOwn = travelling !== undefined;
			clearTimeout(travelling);
			travelling = undefined;
			at = entries.here();
			settleSoon();
			// An entry over a page the router does not show: first off it.
			if (at.depth > 0 && at.index !== entries.shown()) return true;
			// Another page: what is open here has no entry there.
			if (at.index !== entries.shown()) {
				for (const layer of layers) {
					layer.isHeld = true;
					layer.isLeft = true;
				}
				return false;
			}
			// Back from another page, because leaving this one was refused.
			if (at.index !== was.index) return false;
			if (!isOwn) closeDownTo(at.depth);
			return true;
		},
	};
}
