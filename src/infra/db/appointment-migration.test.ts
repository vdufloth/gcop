import { beforeEach, describe, expect, it } from "vitest";
import { insert, seedRegistry, stamps } from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import type { Db } from "./client.ts";
import { runMigrations } from "./migrate.ts";

/* Migration 0010: `entries` becomes `appointments`, and `entry_id`, `appointment_id`. */

type Row = Record<string, unknown>;

const LINKED = ["receipts", "invoices", "follow_ups", "clinical_notes"];

const all = (db: Db, table: string) =>
	db.$client.prepare(`select * from ${table} order by id`).all() as Row[];

/** The same row with the column under its new name. */
function renamed({ entry_id, ...row }: Row): Row {
	return { ...row, appointment_id: entry_id };
}

describe("migration of entries to appointments", () => {
	let db: Db;

	beforeEach(() => {
		db = databaseAt("0009_invoices");
		seedRegistry(db);
		const base = { clinic_id: "c1", version: 1, ...stamps };
		insert(db, "entries", {
			...base,
			id: "app",
			date: "2027-02-03",
			patient_id: "pat",
			partner_id: "par",
			amount_cents: 200_000,
			has_invoice: 1,
			tax_rate_bps: 600,
			commission_rate_bps: 4000,
			material_cents: 1500,
			notes: "observação",
		});
		const paid = { ...base, amount_cents: 1000, commission_rate_bps: 4000 };
		insert(db, "receipts", { ...paid, id: "r1", entry_id: "app", date: "2027-02-10" });
		insert(db, "receipts", {
			...paid,
			id: "r2",
			payer_id: "pay",
			expected_date: "2027-03-01",
			has_invoice: 1,
		});
		const invoice = { ...base, amount_cents: 1000, tax_rate_bps: 600 };
		const issued = { ...invoice, issue_date: "2027-02-10" };
		insert(db, "invoices", { ...issued, id: "i1", entry_id: "app" });
		insert(db, "invoices", { ...issued, id: "i2", receipt_id: "r2" });
		insert(db, "follow_ups", {
			...base,
			id: "f1",
			patient_id: "pat",
			entry_id: "app",
			status: "unscheduled",
		});
		insert(db, "clinical_notes", {
			...base,
			id: "n1",
			patient_id: "pat",
			entry_id: "app",
			date: "2027-02-03",
			text: "texto",
			written_on: "2027-02-03",
			created_by: "u1",
		});
	});

	it("keeps every row and every value under the new names", () => {
		const appointments = all(db, "entries");
		const linked = LINKED.map((table) => all(db, table).map(renamed));
		expect(linked.every((rows) => rows.length > 0)).toBe(true);
		runMigrations(db);
		expect(all(db, "appointments")).toEqual(appointments);
		// Later migrations may add columns (`follow_ups.closed_on`).
		expect(LINKED.map((table) => all(db, table))).toMatchObject(linked);
	});

	it("keeps the keys and the checks", () => {
		runMigrations(db);
		const run = (statement: string) => () => db.$client.exec(statement);
		for (const table of LINKED) {
			const keys = db.$client.pragma(`foreign_key_list(${table})`) as Row[];
			expect(keys).toContainEqual(
				expect.objectContaining({
					table: "appointments",
					from: "appointment_id",
					on_delete: "RESTRICT",
				}),
			);
		}
		expect(run("delete from appointments")).toThrow(/FOREIGN KEY/);
		expect(run("update receipts set appointment_id = 'gone' where id = 'r1'")).toThrow(
			/FOREIGN KEY/,
		);
		expect(run("update appointments set amount_cents = -1")).toThrow(/CHECK/);
		expect(run("update invoices set appointment_id = null where id = 'i1'")).toThrow(
			/CHECK/,
		);
	});

	it("leaves the old name nowhere but in the names of the checks", () => {
		// Without the tables that later migrations add (0013) and delete (0014).
		const countIndexes = () =>
			db.$client
				.prepare(
					"select count(*) as n from sqlite_master where type = 'index' and tbl_name not in ('transfer_payments', 'fixed_costs', 'fixed_cost_overrides')",
				)
				.get();
		const before = countIndexes();
		runMigrations(db);
		const schema = db.$client
			.prepare("select name, sql from sqlite_master where sql is not null")
			.all() as { name: string; sql: string }[];
		const old = schema.filter(({ name, sql }) =>
			/entr(y|ies)/.test(name + sql.replace(/"entries_\w+_check"/g, "")),
		);
		expect(old).toEqual([]);
		const after = countIndexes();
		expect(after).toEqual(before);
	});
});
