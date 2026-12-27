import { beforeEach, describe, expect, it } from "vitest";
import { insert, receipt, seedRegistry, stamps } from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import type { Db } from "./client.ts";
import { runMigrations } from "./migrate.ts";

/* Migration 0009: what was received with an invoice gets one of its own. */

const invoicesOf = (db: Db) =>
	db.$client.prepare("select * from invoices order by issue_date, id").all() as Record<
		string,
		unknown
	>[];

describe("migration of invoices", () => {
	let db: Db;

	beforeEach(() => {
		db = databaseAt("0008_other_revenue");
		seedRegistry(db);
		insert(db, "entries", {
			id: "app",
			clinic_id: "c1",
			date: "2027-02-03",
			patient_id: "pat",
			amount_cents: 200_000,
			has_invoice: 1,
			tax_rate_bps: 600,
			commission_rate_bps: 0,
			material_cents: 0,
			version: 1,
			...stamps,
		});
	});

	it("makes one invoice per receipt with invoice, with its date, amount and rate", () => {
		receipt(db, "r1", "app", { date: "2027-02-10", amount_cents: 1000 });
		receipt(db, "r2", "app", { date: "2027-03-10", tax_rate_bps: 900 });
		receipt(db, "r3", "app", { has_invoice: 0 });
		runMigrations(db);
		expect(invoicesOf(db)).toMatchObject([
			{
				clinic_id: "c1",
				appointment_id: "app",
				receipt_id: null,
				issue_date: "2027-02-10",
				amount_cents: 1000,
				tax_rate_bps: 600,
				version: 1,
			},
			{ appointment_id: "app", issue_date: "2027-03-10", tax_rate_bps: 900 },
		]);
		const marks = db.$client.prepare("select has_invoice from receipts").all();
		expect(marks).toEqual(Array(3).fill({ has_invoice: null }));
	});

	it("links other revenue to its invoice, and issues none for what is expected", () => {
		const other = { entry_id: null, payer_id: "pay" };
		receipt(db, "got", "app", { ...other, date: "2027-02-28" });
		receipt(db, "due", "app", { ...other, date: null, expected_date: "2027-03-01" });
		runMigrations(db);
		expect(invoicesOf(db)).toMatchObject([{ appointment_id: null, receipt_id: "got" }]);
		const kept = db.$client.prepare("select has_invoice from receipts").all();
		expect(kept).toEqual([{ has_invoice: 1 }, { has_invoice: 1 }]);
		// The keys are back on, and protect what has an invoice.
		expect(() => db.$client.exec("delete from receipts where id = 'got'")).toThrow(
			/FOREIGN KEY/,
		);
	});

	it("refuses an invoice of both or of neither", () => {
		receipt(db, "r1", "app", {});
		runMigrations(db);
		const base = {
			clinic_id: "c1",
			issue_date: "2027-03-01",
			amount_cents: 1,
			tax_rate_bps: 0,
			version: 1,
			...stamps,
		};
		expect(() => insert(db, "invoices", { ...base, id: "a" })).toThrow(/CHECK/);
		expect(() =>
			insert(db, "invoices", {
				...base,
				id: "b",
				appointment_id: "app",
				receipt_id: "r1",
			}),
		).toThrow(/CHECK/);
	});
});
