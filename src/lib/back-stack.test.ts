import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type BackStack, createBackStack, LOST_MS, type Place } from "./back-stack.ts";

/**
 * A browser with its entries and a router that follows it. As in the real one,
 * going over entries takes a while: `arrive` finishes what was asked for.
 */
function openBrowser(entries: Place[] = [{ index: 0, depth: 0 }]) {
	let current = entries.length - 1;
	let shown = entries[current]?.index ?? 0;
	const asked: number[] = [];
	const told: number[] = [];
	const here = () => entries[current] ?? { index: 0, depth: 0 };
	const add = (place: Place) => {
		entries.splice(current + 1);
		entries.push(place);
		current += 1;
	};
	const stack: BackStack = createBackStack({
		here,
		shown: () => shown,
		push: (depth) => add({ index: here().index, depth }),
		go: (delta) => asked.push(delta),
	});

	/** The browser goes `delta` entries away, as by its own buttons. */
	async function press(delta: number, isRefused = false): Promise<void> {
		const target = current + delta;
		if (!entries[target]) return;
		current = target;
		if (!stack.popped()) {
			told.push(here().index);
			if (!isRefused) {
				shown = here().index;
				stack.moved();
			}
		}
		await Promise.resolve();
	}

	async function arrive(): Promise<void> {
		await Promise.resolve();
		for (let next = asked.shift(); next !== undefined; next = asked.shift()) {
			await press(next);
		}
	}

	/** The router opens another page. */
	async function navigate(): Promise<void> {
		stack.move(() => {
			shown += 1;
			add({ index: shown, depth: 0 });
			stack.moved();
		});
		await arrive();
	}

	return { stack, entries, asked, told, here, press, arrive, navigate };
}

const PAGE = { index: 0, depth: 0 };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("createBackStack", () => {
	it("gives each open layer an entry, and 'back' closes the top one only", async () => {
		const { stack, entries, told, press, arrive, here } = openBrowser();
		const closed: string[] = [];
		const closing = (name: string) => () => closed.push(name) > 0;
		stack.open({ onBack: closing("form") });
		await arrive();
		stack.open({ onBack: closing("question") });
		await arrive();
		expect(entries.map(({ depth }) => depth)).toEqual([0, 1, 2]);

		await press(-1);
		expect(closed).toEqual(["question"]);
		await press(-1);
		expect(closed).toEqual(["question", "form"]);
		expect(here()).toEqual(PAGE);
		expect(told).toEqual([]);
	});

	it("goes back over the entry of a layer closed in another way", async () => {
		const { stack, asked, arrive, here, told } = openBrowser();
		const onBack = vi.fn(() => true);
		const close = stack.open({ onBack });
		await arrive();
		close();
		await Promise.resolve();
		expect(asked).toEqual([-1]);
		await arrive();
		expect(here()).toEqual(PAGE);
		expect(onBack).not.toHaveBeenCalled();
		expect(told).toEqual([]);
	});

	it("does not touch the history when a layer takes the place of another", async () => {
		const { stack, asked, entries, arrive } = openBrowser();
		const close = stack.open({ onBack: () => true });
		await arrive();
		close();
		stack.open({ onBack: () => true });
		await Promise.resolve();
		expect(asked).toEqual([]);
		expect(entries).toHaveLength(2);
	});

	it("refused, goes forward to the same entry, and asks again the next time", async () => {
		const { stack, entries, asked, press, arrive, here } = openBrowser();
		const onBack = vi.fn(() => false);
		stack.open({ onBack });
		await arrive();
		for (const times of [1, 2]) {
			await press(-1);
			expect(onBack).toHaveBeenCalledTimes(times);
			expect(asked).toEqual([1]);
			await arrive();
			expect(here().depth).toBe(1);
			expect(entries).toHaveLength(2);
		}
	});

	it("'forward' to the entry of a closed layer opens nothing", async () => {
		const { stack, press, arrive, here, told } = openBrowser();
		stack.open({ onBack: () => true });
		await arrive();
		await press(-1);
		await press(1);
		await arrive();
		expect(here()).toEqual(PAGE);
		expect(told).toEqual([]);
	});

	it("the router moves only when no entry is left over the page", async () => {
		const { stack, entries, arrive, navigate } = openBrowser();
		const close = stack.open({ onBack: () => true });
		await arrive();
		close();
		await navigate();
		expect(entries).toEqual([PAGE, { index: 1, depth: 0 }]);
	});

	it("a layer that outlives the move has an entry on the new page, once it is there", async () => {
		const { stack, entries, arrive, navigate } = openBrowser();
		stack.open({ onBack: () => true });
		await arrive();
		await navigate();
		expect(entries).toEqual([PAGE, { index: 1, depth: 0 }]);
		stack.release();
		await arrive();
		expect(entries).toEqual([PAGE, { index: 1, depth: 0 }, { index: 1, depth: 1 }]);
	});

	it("a move that was refused leaves the layer with its entry", async () => {
		const { stack, entries, arrive, here } = openBrowser();
		stack.open({ onBack: () => true });
		await arrive();
		stack.move(() => undefined);
		await arrive();
		expect(here().depth).toBe(0);
		stack.refused();
		await arrive();
		expect(here().depth).toBe(1);
		expect(entries).toHaveLength(2);
	});

	it("several steps at once are the router's; refused, the layer keeps its entry", async () => {
		const { stack, told, press, arrive, here } = openBrowser([
			PAGE,
			{ index: 1, depth: 0 },
		]);
		const onBack = vi.fn(() => true);
		stack.open({ onBack });
		await arrive();
		await press(-2, true);
		stack.refused();
		await arrive();
		// The router puts the page back by itself, and has to hear of it.
		await press(1, true);
		await arrive();
		expect(told).toEqual([0, 1]);
		expect(here()).toEqual({ index: 1, depth: 1 });
		expect(onBack).not.toHaveBeenCalled();
	});

	it("several steps at once, accepted, add nothing to the page they lead to", async () => {
		const { stack, entries, press, arrive, here } = openBrowser([
			PAGE,
			{ index: 1, depth: 0 },
		]);
		const onLeft = vi.fn();
		const close = stack.open({ onBack: () => true, onLeft });
		await arrive();
		const before = [...entries];
		await press(-2);
		expect(onLeft).not.toHaveBeenCalled();
		stack.release();
		await arrive();
		expect(onLeft).toHaveBeenCalledOnce();
		expect(entries).toEqual(before);
		close();
		stack.release();
		await arrive();
		expect(entries).toEqual(before);
		expect(here()).toEqual(PAGE);
	});

	it("a page reloaded over an entry goes back to its own", async () => {
		const { stack, arrive, here, told } = openBrowser([PAGE, { index: 0, depth: 1 }]);
		stack.settle();
		await arrive();
		expect(here()).toEqual(PAGE);
		expect(told).toEqual([]);
	});

	it("landing on the entry of another page shows that page", async () => {
		const { stack, press, arrive, here, told } = openBrowser([
			PAGE,
			{ index: 1, depth: 0 },
		]);
		stack.open({ onBack: () => true });
		await arrive();
		await press(-1);
		await press(-1);
		await press(2);
		await arrive();
		expect(here()).toEqual({ index: 1, depth: 0 });
		expect(told).toEqual([0, 1]);
	});

	it("the app still moves when the browser never arrives", async () => {
		const { stack, arrive } = openBrowser();
		stack.open({ onBack: () => true });
		await arrive();
		const work = vi.fn();
		stack.move(work);
		expect(work).not.toHaveBeenCalled();
		vi.advanceTimersByTime(LOST_MS);
		expect(work).toHaveBeenCalledOnce();
	});
});
