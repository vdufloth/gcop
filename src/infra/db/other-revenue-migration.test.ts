import { beforeEach, describe, expect, it } from "vitest";
import {
	count,
	entry,
	insert,
	receipt,
	rows,
	seedRegistry,
	stamps,
} from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import type { Db } from "./client.ts";
import { runMigrations } from "./migrate.ts";

/* Migration 0008: contracts leave `entries` and become other revenue. */

describe("migration of contracts to other revenue", () => {
	let db: Db;

	beforeEach(() => {
		db = databaseAt("0007_tooth_records");
		seedRegistry(db);
	});

	it("keeps appointments, their receipts and what points to them", () => {
		entry(db, "app", { kind: "appointment", patient_id: "pat", payer_id: null });
		receipt(db, "r1", "app", { notes: "sinal" });
		insert(db, "follow_ups", {
			id: "f1",
			clinic_id: "c1",
			patient_id: "pat",
			entry_id: "app",
			status: "unscheduled",
			version: 1,
			...stamps,
		});
		runMigrations(db);
		expect(count(db, "appointments")).toBe(1);
		expect(count(db, "follow_ups")).toBe(1);
		expect(rows(db, "r1")).toMatchObject({
			appointment_id: "app",
			payer_id: null,
			date: "2027-02-28",
			expected_date: null,
			notes: "sinal",
		});
		// The keys are back on, and still protect the appointment.
		expect(() => db.$client.exec("delete from appointments")).toThrow(/FOREIGN KEY/);
	});

	it("turns each payment of a contract into other revenue with its frozen terms", () => {
		entry(db, "con", { description: "Horas de fevereiro", notes: "do contrato" });
		receipt(db, "r1", "con", {
			partner_id: "par",
			commission_rate_bps: 4000,
			notes: "parcela 1",
		});
		receipt(db, "r2", "con", { date: "2027-03-10", has_invoice: 0 });
		runMigrations(db);
		expect(count(db, "appointments")).toBe(0);
		// Fully paid: nothing is left to receive.
		expect(count(db, "receipts")).toBe(2);
		expect(rows(db, "r1")).toMatchObject({
			appointment_id: null,
			payer_id: "pay",
			description: "Horas de fevereiro",
			date: "2027-02-28",
			expected_date: "2027-02-03",
			amount_cents: 100_000,
			partner_id: "par",
			commission_rate_bps: 4000,
			has_invoice: 1,
			notes: "parcela 1\ndo contrato",
		});
		expect(rows(db, "r2")).toMatchObject({ date: "2027-03-10", has_invoice: 0 });
	});

	it.each([
		["unpaid", [], 200_000],
		["partly paid", [150_000], 50_000],
	])("keeps the balance of an %s contract as expected", (_, paid, balance) => {
		entry(db, "con", { partner_id: "par", commission_rate_bps: 2500 });
		paid.forEach((amount, index) => {
			receipt(db, `r${index}`, "con", { amount_cents: amount });
		});
		runMigrations(db);
		expect(rows(db, "con")).toMatchObject({
			appointment_id: null,
			payer_id: "pay",
			date: null,
			expected_date: "2027-02-03",
			amount_cents: balance,
			partner_id: "par",
			commission_rate_bps: 2500,
			has_invoice: 1,
			version: 1,
		});
	});

	it("leaves nothing expected for an overpaid contract", () => {
		entry(db, "con");
		receipt(db, "r1", "con", { amount_cents: 250_000 });
		runMigrations(db);
		expect(rows(db, "con")).toBeUndefined();
		expect(rows(db, "r1")).toMatchObject({ amount_cents: 250_000 });
	});

	it.each([
		[1200, "Horas de março", "Horas de março · 20 h"],
		[90, "Horas de março", "Horas de março · 1,5 h"],
		[6000, null, "100 h"],
		[75, "", "1,25 h"],
		[null, null, null],
	])("writes %s minutes into the description", (minutes, description, expected) => {
		entry(db, "con", { duration_minutes: minutes, description });
		runMigrations(db);
		expect(rows(db, "con")?.description).toBe(expected);
	});

	it.each([
		["sem valor", (old: Db) => entry(old, "con", { amount_cents: 0 })],
		["material", (old: Db) => entry(old, "con", { material_cents: 100 })],
		[
			"retorno",
			(old: Db) => {
				entry(old, "con");
				insert(old, "follow_ups", {
					id: "f1",
					clinic_id: "c1",
					patient_id: "pat",
					entry_id: "con",
					status: "unscheduled",
					version: 1,
					...stamps,
				});
			},
		],
		[
			"anotação clínica",
			(old: Db) => {
				entry(old, "con");
				insert(old, "clinical_notes", {
					id: "n1",
					clinic_id: "c1",
					patient_id: "pat",
					entry_id: "con",
					date: "2027-02-03",
					text: "texto",
					written_on: "2027-02-03",
					created_by: "u1",
					version: 1,
					...stamps,
				});
			},
		],
	])("stops before writing when a contract has %s", (what, seed) => {
		db.$client.pragma("foreign_keys = OFF");
		seed(db);
		db.$client.pragma("foreign_keys = ON");
		expect(() => runMigrations(db)).toThrow(new RegExp(`nada foi gravado.*${what}: 1`));
		// The old table is untouched.
		const kinds = db.$client.prepare("select kind from entries").all();
		expect(kinds).toEqual([{ kind: "contract" }]);
	});

	it("keeps the procedure next to the description", () => {
		insert(db, "procedures", {
			id: "pro",
			clinic_id: "c1",
			name: "Consultoria",
			name_key: "consultoria",
			sort_order: 0,
			active: 1,
			...stamps,
		});
		entry(db, "con", { procedure_id: "pro", description: "Fevereiro" });
		entry(db, "bare", { procedure_id: "pro" });
		runMigrations(db);
		expect(rows(db, "con")?.description).toBe("Fevereiro · Consultoria");
		expect(rows(db, "bare")?.description).toBe("Consultoria");
	});

	it("stops with the old schema intact when a row already points to nothing", () => {
		entry(db, "con");
		db.$client.pragma("foreign_keys = OFF");
		receipt(db, "r1", "gone", {});
		db.$client.pragma("foreign_keys = ON");
		expect(() => runMigrations(db)).toThrow(/before the migrations: 1 rows/);
		expect(db.$client.prepare("select kind from entries").all()).toHaveLength(1);
	});

	it("refuses a receipt of an entry without a date, and one of both or neither", () => {
		entry(db, "app", { kind: "appointment", patient_id: "pat", payer_id: null });
		runMigrations(db);
		const base = {
			clinic_id: "c1",
			amount_cents: 1,
			commission_rate_bps: 0,
			version: 1,
			...stamps,
		};
		const refused = [
			{ id: "a", appointment_id: "app", expected_date: "2027-03-01" },
			{ id: "b", appointment_id: "app", payer_id: "pay", date: "2027-03-01" },
			{ id: "c", date: "2027-03-01" },
			{ id: "d", payer_id: "pay", has_invoice: 0 },
			{ id: "e", payer_id: "pay", date: "2027-03-01" },
		];
		for (const row of refused) {
			expect(() => insert(db, "receipts", { ...base, ...row })).toThrow(/CHECK/);
		}
	});
});
