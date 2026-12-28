import { redirect } from "@tanstack/react-router";
import { describe, expect, it, vi } from "vitest";
import { appendPage, firstList, type Listed } from "./-patient-search.ts";

function patient(name: string): Listed["patients"][number] {
	return {
		id: name,
		name,
		birthDate: null,
		guardianName: null,
		guardianPhone: null,
		notes: null,
		active: true,
		version: 1,
		lastAppointment: null,
		nextFollowUp: null,
	};
}

const everyone = { query: "", includeInactive: false };
const first: Listed = {
	criteria: everyone,
	patients: [patient("Paciente A")],
	hasMore: true,
	nextCursor: "Paciente A",
};
const nextPage = {
	patients: [patient("Paciente B")],
	hasMore: false,
	nextCursor: null,
};

describe("appendPage", () => {
	it("appends the page to the list it was asked for", () => {
		expect(appendPage(first, first, nextPage)).toEqual({
			criteria: everyone,
			patients: [patient("Paciente A"), patient("Paciente B")],
			hasMore: false,
			nextCursor: null,
		});
	});

	it("drops a page that arrives after a newer search answered", () => {
		const newer: Listed = {
			criteria: { query: "gabi", includeInactive: false },
			patients: [patient("Gabi Teste")],
			hasMore: false,
			nextCursor: null,
		};
		expect(appendPage(newer, first, nextPage)).toBe(newer);
	});

	it("drops a page already appended", () => {
		const appended = appendPage(first, first, nextPage);
		expect(appendPage(appended, first, nextPage)).toBe(appended);
	});
});

describe("firstList", () => {
	/** Pages of one patient, by the cursor. */
	const pages: Record<string, Omit<Listed, "criteria">> = {
		"": { patients: [patient("A")], hasMore: true, nextCursor: "A" },
		A: { patients: [patient("B")], hasMore: true, nextCursor: "B" },
		B: { patients: [patient("C")], hasMore: false, nextCursor: null },
	};
	const pagesOf = () =>
		vi.fn(async ({ after = "" }: { after?: string }) => {
			const page = pages[after];
			if (!page) throw new Error(`no page after ${after}`);
			return page;
		});

	it("opens on the first page, without a search", async () => {
		const find = pagesOf();
		const list = await firstList(find, { includeInactive: true, left: undefined });
		expect(find.mock.calls).toEqual([[{ query: "", includeInactive: true }]]);
		expect(list).toMatchObject({ nextCursor: "A", isRestored: false });
	});

	it("asks again for the search and the pages a list was left with", async () => {
		const find = pagesOf();
		const left = { query: "teste", count: 2 };
		const list = await firstList(find, { includeInactive: false, left });
		expect(list.patients.map(({ name }) => name)).toEqual(["A", "B"]);
		expect(list).toMatchObject({ criteria: { query: "teste" }, isRestored: true });
		expect(find).toHaveBeenLastCalledWith({
			query: "teste",
			includeInactive: false,
			after: "A",
		});
	});

	it("stops at the end of a list that got shorter", async () => {
		const left = { query: "", count: 150 };
		const list = await firstList(pagesOf(), { includeInactive: false, left });
		expect(list.patients).toHaveLength(3);
		expect(list.hasMore).toBe(false);
	});

	it("shows what came when a page after the first does not", async () => {
		const find = pagesOf();
		find.mockImplementation(async ({ after = "" }: { after?: string }) => {
			if (after === "B" || !pages[after]) throw new Error("no answer");
			return pages[after];
		});
		const left = { query: "", count: 3 };
		const list = await firstList(find, { includeInactive: false, left });
		expect(list.patients.map(({ name }) => name)).toEqual(["A", "B"]);
		// The rest can still be asked for.
		expect(list).toMatchObject({ hasMore: true, nextCursor: "B", isRestored: true });
	});

	it("does not take a session that ended for a page missing", async () => {
		const find = pagesOf();
		const toLogin = redirect({ to: "/login" });
		find.mockImplementation(async ({ after = "" }: { after?: string }) => {
			if (after !== "") throw toLogin;
			return pages[""] as Omit<Listed, "criteria">;
		});
		const left = { query: "", count: 3 };
		await expect(firstList(find, { includeInactive: false, left })).rejects.toBe(
			toLogin,
		);
	});
});
