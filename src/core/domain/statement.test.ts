import { describe, expect, it } from "vitest";
import { billedByProcedure, receivedBySource } from "./statement.ts";

describe("receivedBySource", () => {
	it("splits what was received into appointments and other revenue", () => {
		expect(
			receivedBySource([
				{ source: "other", amountCents: 90_000 },
				{ source: "appointment", amountCents: 15_000 },
				{ source: "other", amountCents: 5000 },
			]),
		).toEqual([
			{ source: "appointment", count: 1, receivedCents: 15_000 },
			{ source: "other", count: 2, receivedCents: 95_000 },
		]);
	});

	it("always answers both sources, appointments first", () => {
		expect(receivedBySource([]).map((row) => row.source)).toEqual([
			"appointment",
			"other",
		]);
	});
});

describe("billedByProcedure", () => {
	it("adds up per procedure, largest first, gathering those without one", () => {
		expect(
			billedByProcedure([
				{ amountCents: 10_000, procedureId: "p1" },
				{ amountCents: 60_000, procedureId: null },
				{ amountCents: 10_000, procedureId: "p1" },
				{ amountCents: 1, procedureId: null },
			]),
		).toEqual([
			{ procedureId: null, appointmentCount: 2, billedCents: 60_001 },
			{ procedureId: "p1", appointmentCount: 2, billedCents: 20_000 },
		]);
	});
});
