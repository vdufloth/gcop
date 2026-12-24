import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { backfillGuardianSearchNames, syncPatientContacts } from "./backfills.ts";
import type { Db } from "./client.ts";

/**
 * Applies every pending migration from the `drizzle/` folder, then the data
 * steps SQL cannot do (`backfills.ts`; each one only touches rows still
 * missing its value).
 */
export function runMigrations(db: Db, migrationsFolder = "./drizzle"): void {
	migrate(db, { migrationsFolder });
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

/**
 * Whether the database is behind the `drizzle/` folder. For commands that must
 * not change the schema themselves (a dry run, a read-only check): they refuse
 * to run instead of migrating as a side effect.
 *
 * Example: `if (hasPendingMigrations(db)) throw new Error("run db:migrate first")`.
 */
export function hasPendingMigrations(db: Db, migrationsFolder = "./drizzle"): boolean {
	const known = readMigrationFiles({ migrationsFolder }).length;
	return appliedMigrationCount(db) < known;
}
