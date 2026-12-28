/*
 * What makes a screen "loading" besides the router: a filter already changed
 * on its control whose list was not asked for yet (lib/filter-moves.ts). The
 * clinic layout marks its `<main>` busy with both, and styles.css draws the bar.
 */

let holders = 0;
const watchers = new Set<() => void>();

function tell(): void {
	for (const watcher of watchers) watcher();
}

/**
 * Marks the screen busy until the answered function is called.
 *
 * Example: `useEffect(() => (waiting ? holdBusy() : undefined), [waiting])`.
 */
export function holdBusy(): () => void {
	holders += 1;
	tell();
	let isHeld = true;
	return () => {
		if (!isHeld) return;
		isHeld = false;
		holders -= 1;
		tell();
	};
}

export function isHeldBusy(): boolean {
	return holders > 0;
}

export function watchBusy(watcher: () => void): () => void {
	watchers.add(watcher);
	return () => watchers.delete(watcher);
}
