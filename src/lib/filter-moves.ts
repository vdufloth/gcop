/*
 * How the filters of a screen reach the address. What changes is on the
 * control at once; the navigation follows, and this decides when and how:
 *
 * - a change by itself goes right away; quick ones (a key held on the year)
 *   go once, `SETTLE_MS` after the last;
 * - a change of a "step" (the month, a patient's tab) adds a history entry, so
 *   that "back" undoes it; any other filter replaces the current one;
 * - changes of the same step in a row count as one entry, and coming back to
 *   where they started takes that entry away instead of repeating an address.
 */

/** How long after the last of several quick changes the screen loads. */
export const SETTLE_MS = 300;

/** Changes of the same control this close together are one step of "back". */
export const SAME_STEP_MS = 1500;

/** "back": over the entry the steps in a row had added. */
export type FilterMove = "push" | "replace" | "back";

export interface FilterMovesOptions<Search> {
	/** The fields whose change "back" undoes. */
	steps: readonly (keyof Search)[];
	/** Whether two searches show the same screen. */
	isSame: (one: Search, other: Search) => boolean;
	/** Navigates; settles when the screen has loaded. */
	go: (next: Search, move: FilterMove) => Promise<unknown>;
	/** What the controls show while it loads; null when the screen caught up. */
	onPending: (pending: Search | null) => void;
}

export interface FilterMoves<Search> {
	/** `current`: what the screen shows, on which the first change is made. */
	show: (current: Search, changes: Partial<Search>) => void;
	/** Somebody else navigated, or the screen is gone: nothing more to do. */
	forget: () => void;
}

/** Changes in a row of one control: where they started, and when the last one was. */
interface Run<Search> {
	control: string;
	origin: Search;
	at: number;
}

/**
 * Whether two searches have the same value in every field; a field that is
 * undefined is the same as one that is absent.
 *
 * Example: `sameFields({ month: "2027-03" }, { month: "2027-03", status: undefined })` → `true`.
 */
export function sameFields<Search extends object>(one: Search, other: Search): boolean {
	const keys = Object.keys({ ...one, ...other }) as (keyof Search)[];
	return keys.every((key) => one[key] === other[key]);
}

/**
 * Example: `createFilterMoves({ steps: ["month"], isSame: sameFields, go, onPending })`,
 * then `moves.show(search, { month: "2027-04" })`.
 */
export function createFilterMoves<Search extends object>({
	steps,
	isSame,
	go,
	onPending,
}: FilterMovesOptions<Search>): FilterMoves<Search> {
	/** The latest value asked for, even before it was rendered or sent. */
	let latest: Search | null = null;
	/** The last value sent (or the screen's): what the current entry shows. */
	let sent: Search | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let queued: FilterMove | null = null;
	let run: Run<Search> | null = null;
	let changedAt = Number.NEGATIVE_INFINITY;
	let requests = 0;

	/** The step these changes make, by the fields they set; null when they make none. */
	function stepOf(from: Search, changes: Partial<Search>): string | null {
		const given = steps.filter((key) => key in changes);
		if (given.every((key) => changes[key] === from[key])) return null;
		// The year's control clears the month and the month's clears the year:
		// what is set tells one from the other.
		const set = given.filter((key) => changes[key] !== undefined);
		return (set.length > 0 ? set : given).join();
	}

	function queue(control: string | null, origin: Search, at: number): void {
		if (control === null) {
			queued ??= "replace";
			run = null;
		} else if (run?.control === control && at - run.at < SAME_STEP_MS) {
			run.at = at;
			queued ??= "replace";
		} else {
			run = { control, origin, at };
			queued = "push";
		}
	}

	/** What the queued changes come to, now that they are sent. */
	function takeMove(next: Search, before: Search): FilterMove {
		const move = queued ?? "replace";
		queued = null;
		// There and back before anything was sent: no entry was added.
		if (move === "push" && isSame(next, before)) {
			run = null;
			return "replace";
		}
		if (move === "replace" && run !== null && isSame(next, run.origin)) {
			run = null;
			return "back";
		}
		return move;
	}

	function send(before: Search): void {
		timer = undefined;
		if (latest === null) return;
		const next = latest;
		const move = takeMove(next, before);
		sent = next;
		requests += 1;
		const request = requests;
		const settle = () => {
			// Only the last request settles, and not over a change still waiting.
			if (requests !== request || timer !== undefined) return;
			latest = null;
			sent = null;
			onPending(null);
		};
		go(next, move).then(settle, settle);
	}

	return {
		show(current, changes) {
			const from = latest ?? current;
			const before = sent ?? current;
			const at = Date.now();
			queue(stepOf(from, changes), before, at);
			latest = { ...from, ...changes };
			onPending(latest);
			const isQuick = at - changedAt < SETTLE_MS;
			changedAt = at;
			clearTimeout(timer);
			if (isQuick) timer = setTimeout(() => send(before), SETTLE_MS);
			else send(before);
		},
		forget() {
			clearTimeout(timer);
			timer = undefined;
			latest = null;
			sent = null;
			queued = null;
			run = null;
			changedAt = Number.NEGATIVE_INFINITY;
			requests += 1;
			onPending(null);
		},
	};
}
