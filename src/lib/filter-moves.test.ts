import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	createFilterMoves,
	SAME_STEP_MS,
	SETTLE_MS,
	sameFields,
} from "./filter-moves.ts";

interface Search {
	month?: string;
	partner?: string;
	status?: string;
}

const MARCH: Search = { month: "2027-03" };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Filters over a screen whose loads end when `load` is called. */
function screenOf(current: Search = MARCH) {
	const sent: [string, Search][] = [];
	const waiting: (() => void)[] = [];
	const screen = { shown: current, pending: null as Search | null };
	const moves = createFilterMoves<Search>({
		steps: ["month", "partner"],
		isSame: sameFields,
		onPending: (pending) => {
			screen.pending = pending;
		},
		go: (next, move) => {
			sent.push([move, next]);
			return new Promise<void>((done) => {
				waiting.push(() => {
					screen.shown = next;
					done();
				});
			});
		},
	});
	return {
		sent,
		screen,
		moves,
		show: (changes: Partial<Search>) => moves.show(screen.shown, changes),
		/** The screen loads what was asked for last. */
		load: async () => {
			waiting.pop()?.();
			await vi.advanceTimersByTimeAsync(0);
		},
	};
}

describe("what 'back' undoes", () => {
	it("adds an entry for a step and replaces it for a filter", async () => {
		const { sent, show, load } = screenOf();
		show({ month: "2027-04" });
		await load();
		vi.advanceTimersByTime(SAME_STEP_MS);
		show({ status: "open" });
		await load();
		expect(sent).toEqual([
			["push", { month: "2027-04" }],
			["replace", { month: "2027-04", status: "open" }],
		]);
	});

	it("does not take a step that changes nothing for one", () => {
		const { sent, show } = screenOf();
		show({ month: "2027-03", status: "open" });
		expect(sent[0]?.[0]).toBe("replace");
	});

	it("counts changes in a row of one control as one entry", async () => {
		const { sent, show, load } = screenOf();
		for (const month of ["2027-04", "2027-05", "2027-06"]) {
			show({ month });
			await load();
			vi.advanceTimersByTime(SAME_STEP_MS - 1);
		}
		expect(sent.map(([move]) => move)).toEqual(["push", "replace", "replace"]);
		vi.advanceTimersByTime(SAME_STEP_MS);
		show({ month: "2027-07" });
		expect(sent.at(-1)?.[0]).toBe("push");
	});

	it("adds another entry for another control, and after another filter", async () => {
		const { sent, show, load } = screenOf();
		const inARow = async (changes: Partial<Search>) => {
			show(changes);
			await load();
			vi.advanceTimersByTime(SETTLE_MS);
		};
		await inARow({ month: "2027-04" });
		await inARow({ partner: "p1" });
		await inARow({ status: "open" });
		await inARow({ partner: "p2" });
		expect(sent.map(([move]) => move)).toEqual(["push", "push", "replace", "push"]);
	});

	it("goes back instead of repeating the address it started from", async () => {
		const { sent, show, load } = screenOf();
		show({ month: "2027-04" });
		await load();
		vi.advanceTimersByTime(SETTLE_MS);
		show({ month: "2027-03" });
		await load();
		expect(sent.map(([move]) => move)).toEqual(["push", "back"]);
		// The next change is a step of its own.
		vi.advanceTimersByTime(SETTLE_MS);
		show({ month: "2027-02" });
		expect(sent.at(-1)?.[0]).toBe("push");
	});
});

describe("quick changes", () => {
	it("load the first and the last, and show each at once", async () => {
		const { sent, show, screen, load } = screenOf();
		for (const month of ["2027-04", "2027-05", "2027-06", "2027-07"]) {
			show({ month });
			expect(screen.pending).toEqual({ month });
			vi.advanceTimersByTime(120);
		}
		expect(sent).toHaveLength(1);
		vi.advanceTimersByTime(SETTLE_MS);
		expect(sent).toEqual([
			["push", { month: "2027-04" }],
			["replace", { month: "2027-07" }],
		]);
		await load();
		expect(screen.pending).toBeNull();
	});

	it("add up on what was asked before, not on the screen", () => {
		const { sent, show } = screenOf();
		show({ status: "open" });
		show({ month: "2027-04" });
		vi.advanceTimersByTime(SETTLE_MS);
		expect(sent.at(-1)).toEqual(["push", { month: "2027-04", status: "open" }]);
	});

	it("keep showing the last one when an earlier load ends first", async () => {
		const { show, screen, load } = screenOf();
		show({ month: "2027-04" });
		show({ month: "2027-05" });
		await load();
		expect(screen.pending).toEqual({ month: "2027-05" });
	});

	it("that end where they began add no entry", () => {
		const { sent, show } = screenOf();
		show({ status: "open" });
		show({ month: "2027-04" });
		show({ month: "2027-03" });
		vi.advanceTimersByTime(SETTLE_MS);
		expect(sent.map(([move]) => move)).toEqual(["replace", "replace"]);
	});
});

it("forgets what was waiting when somebody else navigates", () => {
	const { sent, show, moves, screen } = screenOf();
	show({ month: "2027-04" });
	show({ month: "2027-05" });
	moves.forget();
	vi.advanceTimersByTime(SAME_STEP_MS);
	expect(sent).toHaveLength(1);
	expect(screen.pending).toBeNull();
	// And the run is over: the next change is a step again.
	show({ month: "2027-06" });
	expect(sent.at(-1)?.[0]).toBe("push");
});

it("a load that fails gives the controls back to the screen", async () => {
	let pending: Search | null = null;
	const moves = createFilterMoves<Search>({
		steps: ["month"],
		isSame: sameFields,
		onPending: (next) => {
			pending = next;
		},
		go: () => Promise.reject(new Error("no answer")),
	});
	moves.show(MARCH, { month: "2027-04" });
	expect(pending).toEqual({ month: "2027-04" });
	await vi.advanceTimersByTimeAsync(0);
	expect(pending).toBeNull();
});
