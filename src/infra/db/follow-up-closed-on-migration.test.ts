import { expect, it } from "vitest";
import { insert, seedRegistry, stamps } from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import type { Db } from "./client.ts";
import { runMigrations } from "./migrate.ts";
import { createFollowUpRepository } from "./repositories/follow-up.ts";

/* Migration 0011: the day a follow-up was closed, which nobody knows of the old ones. */

type Row = Record<string, unknown>;

/** Every table but the list of migrations, with its rows. */
function everything(db: Db): Record<string, Row[]> {
	const tables = db.$client
		.prepare(
			"select name from sqlite_master where type = 'table' and name not like '\\_\\_%' escape '\\' order by name",
		)
		.all() as { name: string }[];
	return Object.fromEntries(
		tables.map(({ name }) => [
			name,
			db.$client.prepare(`select * from "${name}" order by rowid`).all() as Row[],
		]),
	);
}

it("adds the day empty to every follow-up and changes nothing else", async () => {
	const db = databaseAt("0010_appointments");
	seedRegistry(db);
	const base = { clinic_id: "c1", patient_id: "pat", ...stamps };
	insert(db, "appointments", {
		...base,
		id: "app",
		date: "2027-02-03",
		amount_cents: 200_000,
		has_invoice: 0,
		tax_rate_bps: 600,
		commission_rate_bps: 4000,
		material_cents: 0,
		version: 2,
	});
	["unscheduled", "scheduled", "attended", "dropped"].forEach((status, index) => {
		insert(db, "follow_ups", {
			...base,
			id: `f${index}`,
			appointment_id: index === 2 ? "app" : null,
			due_date: index === 0 ? null : `2027-03-0${index}`,
			status,
			notes: `observação ${index}`,
			version: index + 1,
			updated_at: 1000 + index,
		});
	});
	const before = everything(db);
	expect(before.follow_ups).toHaveLength(4);

	runMigrations(db);

	expect(everything(db)).toEqual({
		...before,
		follow_ups: before.follow_ups?.map((row) => ({ ...row, closed_on: null })),
	});
	// The app reads them, in the order they had: the last changed first.
	const closed = await createFollowUpRepository(db).listClosed("c1", {
		statuses: ["attended", "dropped"],
		limit: 10,
	});
	expect(closed.map(({ followUp }) => [followUp.id, followUp.closedOn])).toEqual([
		["f3", null],
		["f2", null],
	]);
});
