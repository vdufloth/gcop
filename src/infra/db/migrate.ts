import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { backfillGuardianSearchNames, syncPatientContacts } from "./backfills.ts";
import type { Db } from "./client.ts";
import {
	assertContractsCanLeave,
	assertFixedCostsConverted,
} from "./migration-guards.ts";

/** Refuses to go on when a row points to nothing. */
function assertForeignKeys(db: Db, when: "before" | "after"): void {
	const broken = db.$client.pragma("foreign_key_check") as unknown[];
	if (broken.length === 0) return;
	throw new Error(`Foreign keys broken ${when} the migrations: ${broken.length} rows.`);
}

/**
 * Applies every pending migration from the `drizzle/` folder, then the data
 * steps SQL cannot do (`backfills.ts`; each one only touches rows still
 * missing its value).
 *
 * Foreign keys are off while the migrations run, as SQLite asks for when a
 * table is rebuilt (dropping it would otherwise count as deleting its rows),
 * and are checked on both sides of them.
 */
export function runMigrations(db: Db, migrationsFolder = "./drizzle"): void {
	// Before too: a row already broken must stop here, with the old schema intact.
	assertForeignKeys(db, "before");
	assertContractsCanLeave(db, appliedMigrationCount(db));
	assertFixedCostsConverted(db);
	db.$client.pragma("foreign_keys = OFF");
	try {
		migrate(db, { migrationsFolder });
		assertForeignKeys(db, "after");
	} finally {
		db.$client.pragma("foreign_keys = ON");
	}
	backfillGuardianSearchNames(db);
	syncPatientContacts(db);
}

function appliedMigrationCount(db: Db): number {
	try {
		const counted = db.get<{ applied: number }>(
			sql`select count(*) as applied from __drizzle_migrations`,
		);
		return Number(counted?.applied ?? 0);
	} catch {
		// No migrations table: nothing was ever applied.
		return 0;
	}
}
