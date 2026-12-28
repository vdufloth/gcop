/*
 * What a screen remembers of each entry of the browser's history: how many
 * rows were on it, the groups that were open, the name being searched. "Back"
 * then finds the screen as it was left.
 *
 * Only in this page's memory, by the router's key of the entry. A name must
 * never go to the address, nor to `history.state`, `sessionStorage` or
 * `localStorage`, which stay on the device after "Sair"; this goes with the
 * page. Never filled on the server, where one process serves everybody.
 */

/** Entries remembered at once; the one left longest ago goes first. */
export const MAX_ENTRIES = 50;

const entries = new Map<string, Map<string, unknown>>();

/** As much of a router location as tells its history entry. */
export interface EntryLocation {
	href: string;
	state: { __TSR_key?: string };
}

/** What tells one entry from another: the router's key, as its scroll restoration does. */
export function entryOf(location: EntryLocation): string {
	return location.state.__TSR_key ?? location.href;
}

/**
 * Keeps `value` for `slot` ("rows") of a history entry. Browser only.
 *
 * Example: `rememberAt(entryOf(fromLocation), "rows", 150)`.
 */
export function rememberAt(entry: string, slot: string, value: unknown): void {
	if (typeof window === "undefined") return;
	const kept = entries.get(entry) ?? new Map<string, unknown>();
	kept.set(slot, value);
	// Last again: the oldest ones are first.
	entries.delete(entry);
	entries.set(entry, kept);
	const [oldest] = entries.keys();
	if (entries.size > MAX_ENTRIES && oldest !== undefined) entries.delete(oldest);
}

/** What was kept for `slot` of that entry; undefined for one never left. */
export function rememberedAt(entry: string, slot: string): unknown {
	return entries.get(entry)?.get(slot);
}

/** Forgets one slot, once the screen took it back. */
export function forgetAt(entry: string, slot: string): void {
	entries.get(entry)?.delete(slot);
}

/** Forgets everything ("Sair"). */
export function forgetEntries(): void {
	entries.clear();
}
