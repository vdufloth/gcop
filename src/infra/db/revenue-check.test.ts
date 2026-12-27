import { describe, expect, it } from "vitest";
import { entry, receipt, seedRegistry } from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import type { Db } from "./client.ts";
import { runMigrations } from "./migrate.ts";
import { createRepositories } from "./repositories/index.ts";
import { compareRevenue, readOldRevenue } from "./revenue-check.ts";

const appointment = { kind: "appointment", patient_id: "pat", payer_id: null };

/** Appointments and contracts, paid, partly paid and overpaid, with and without invoice. */
function oldDatabase(): Db {
	const db = databaseAt("0007_tooth_records");
	seedRegistry(db);
	entry(db, "app", {
		...appointment,
		partner_id: "par",
		commission_rate_bps: 4000,
		material_cents: 1234,
	});
	receipt(db, "r1", "app", {
		amount_cents: 33_333,
		partner_id: "par",
		commission_rate_bps: 4000,
	});
	receipt(db, "r2", "app", {
		amount_cents: 12_345,
		date: "2027-03-01",
		has_invoice: 0,
	});
	entry(db, "loose", { ...appointment, date: "2026-12-30", material_cents: 500 });
	entry(db, "partly", { date: "2027-01-31" });
	receipt(db, "r3", "partly", { amount_cents: 150_001, date: "2027-02-01" });
	entry(db, "over");
	receipt(db, "r4", "over", { amount_cents: 210_000 });
	return db;
}

async function contextOf(db: Db) {
	const clinic = await createRepositories(db).clinics.findBySlug("exemplo");
	if (!clinic) throw new Error("The seeded clinic is missing");
	return { clinic, today: "2027-03-15", userId: "", role: "admin" as const };
}

describe("compareRevenue", () => {
	it("finds every month, partner and balance equal after the migrations", async () => {
		const db = oldDatabase();
		const before = readOldRevenue(db);
		runMigrations(db);
		const checks = await compareRevenue(db, await contextOf(db), before);
		// The twelve months of 2026 and of 2027, and what is still owed.
		expect(checks).toHaveLength(25);
		expect(checks.filter((check) => check.different.length > 0)).toEqual([]);
	});

	it("names the figures of a month that changed", async () => {
		const db = oldDatabase();
		const before = readOldRevenue(db);
		runMigrations(db);
		db.$client.exec("delete from invoices where issue_date like '2027-02%'");
		db.$client.exec("update receipts set amount_cents = 1 where id = 'partly'");
		const checks = await compareRevenue(db, await contextOf(db), before);
		expect(checks.filter((check) => check.different.length > 0)).toEqual([
			{ slug: "exemplo", what: "2027-02", different: ["notas", "imposto", "lucro"] },
			{ slug: "exemplo", what: "a receber", different: ["saldo"] },
		]);
	});
});
