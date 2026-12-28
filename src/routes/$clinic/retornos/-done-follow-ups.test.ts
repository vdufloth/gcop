import { describe, expect, it, vi } from "vitest";
import type { DoneFollowUps } from "../../../core/use-cases/follow-ups.ts";
import { doneAsShown, withNextPage } from "./-done-follow-ups.ts";

const cursor = (id: string) => ({ closedOn: null, changedAt: 1, id });

function pageOf(ids: string[], next: string | null, query = ""): DoneFollowUps {
	return {
		query,
		followUps: ids.map((id) => ({ id }) as DoneFollowUps["followUps"][number]),
		total: 3,
		nextCursor: next === null ? null : cursor(next),
	};
}

const idsOf = (list: DoneFollowUps) => list.followUps.map(({ id }) => id);

describe("withNextPage", () => {
	it("adds the page and goes on from its cursor", () => {
		const list = withNextPage(pageOf(["a"], "a"), pageOf(["b"], "b"));
		expect(idsOf(list)).toEqual(["a", "b"]);
		expect(list.nextCursor?.id).toBe("b");
	});

	it("does not list twice one that changed meanwhile", () => {
		const list = withNextPage(pageOf(["a", "b"], "b"), pageOf(["a", "c"], null));
		expect(idsOf(list)).toEqual(["a", "b", "c"]);
	});
});

describe("doneAsShown", () => {
	const finder = () =>
		vi.fn(async ({ query, after }: { query: string; after?: unknown }) => {
			const id = (after as { id: string } | undefined)?.id;
			if (id === undefined) return pageOf(["a"], "a", query);
			return id === "a" ? pageOf(["b"], "b", query) : pageOf(["c"], null, query);
		});

	const ofAll = async () => pageOf(["a"], "a");

	it("asks for the same name, with as many pages as there were", async () => {
		const find = finder();
		const list = await doneAsShown(find, { query: "teste", count: 2 }, ofAll());
		expect(idsOf(list)).toEqual(["a", "b"]);
		expect(find.mock.calls.map(([input]) => input)).toEqual([
			{ query: "teste" },
			{ query: "teste", after: cursor("a") },
		]);
	});

	it("without a name, goes on from the page the board brought", async () => {
		const find = finder();
		const list = await doneAsShown(find, { query: "", count: 2 }, ofAll());
		expect(idsOf(list)).toEqual(["a", "b"]);
		expect(find.mock.calls.map(([input]) => input)).toEqual([
			{ query: "", after: cursor("a") },
		]);
	});

	it("without a name nor more pages, asks for nothing", async () => {
		const find = finder();
		expect(await doneAsShown(find, { query: "", count: 1 }, ofAll())).toEqual(
			pageOf(["a"], "a"),
		);
		expect(find).not.toHaveBeenCalled();
	});
});
