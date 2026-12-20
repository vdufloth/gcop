import { describe, expect, it } from "vitest";
import { revenueByKind, revenueByProcedure } from "./statement.ts";

describe("revenueByKind", () => {
	it("splits billed and received into appointments and contracts", () => {
		const rows = revenueByKind(
			[
				{ kind: "appointment", amountCents: 40_000 },
				{ kind: "appointment", amountCents: 10_000 },
				{ kind: "contract", amountCents: 90_000 },
			],
			[
				{ amountCents: 15_000, entry: { kind: "appointment" } },
				{ amountCents: 90_000, entry: { kind: "contract" } },
				{ amountCents: 5000, entry: { kind: "contract" } },
			],
		);
		expect(rows).toEqual([
			{
				kind: "appointment",
				entryCount: 2,
				revenueCents: 50_000,
				receivedCents: 15_000,
			},
			{ kind: "contract", entryCount: 1, revenueCents: 90_000, receivedCents: 95_000 },
		]);
	});

	it("always answers both kinds, appointments first", () => {
		expect(revenueByKind([], []).map((row) => row.kind)).toEqual([
			"appointment",
			"contract",
		]);
	});
});

describe("revenueByProcedure", () => {
	const limpeza = { procedureId: "p1" };
	const none = { procedureId: null };

	it("adds up per procedure, largest first", () => {
		const rows = revenueByProcedure([
			{ kind: "appointment", amountCents: 10_000, ...limpeza },
			{ kind: "contract", amountCents: 90_000, ...none },
			{ kind: "appointment", amountCents: 10_000, ...limpeza },
		]);
		expect(rows).toEqual([
			{ kind: "contract", ...none, entryCount: 1, revenueCents: 90_000 },
			{ kind: "appointment", ...limpeza, entryCount: 2, revenueCents: 20_000 },
		]);
	});

	it("keeps appointments and contracts without procedure apart", () => {
		const rows = revenueByProcedure([
			{ kind: "appointment", amountCents: 100, ...none },
			{ kind: "contract", amountCents: 200, ...none },
			{ kind: "contract", amountCents: 300, ...none },
		]);
		expect(rows.map((row) => [row.kind, row.entryCount, row.revenueCents])).toEqual([
			["contract", 2, 500],
			["appointment", 1, 100],
		]);
	});

	it("gives a procedure used by both kinds one row per kind", () => {
		const rows = revenueByProcedure([
			{ kind: "contract", amountCents: 300, ...limpeza },
			{ kind: "appointment", amountCents: 100, ...limpeza },
			{ kind: "appointment", amountCents: 100, ...limpeza },
		]);
		expect(rows).toEqual([
			{ kind: "contract", ...limpeza, entryCount: 1, revenueCents: 300 },
			{ kind: "appointment", ...limpeza, entryCount: 2, revenueCents: 200 },
		]);
	});
});
