import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { DomainError } from "../../core/use-cases/context.ts";
import { backfillGuardianSearchNames, syncPatientContacts } from "./backfills.ts";
import type { Db } from "./client.ts";

/** The first migration without contracts in `entries` (`0008_other_revenue`). */
const CONTRACTS_LEAVE_ENTRIES = 9;

function hasTable(db: Db, name: string): boolean {
	const found = db.get<{ total: number }>(
		sql`select count(*) as total from sqlite_master where type = 'table' and name = ${name}`,
	);
	return Number(found?.total ?? 0) > 0;
}

/**
 * Migration 0008 turns contracts into other revenue, which has no material, no
 * follow-up, no clinical note and always an amount. Nothing is thrown away
 * silently: a contract that would lose something stops the migration before anything is written. The message
 * has counts only, never a record.
 */
function assertContractsCanLeave(db: Db): void {
	const applied = appliedMigrationCount(db);
	if (applied === 0 || applied >= CONTRACTS_LEAVE_ENTRIES) return;
	const contractsWith = (condition: string): number => {
		const row = db.get<{ total: number }>(
			sql.raw(
				`select count(*) as total from entries e where e.kind = 'contract' and ${condition}`,
			),
		);
		return Number(row?.total ?? 0);
	};
	const linkedIn = (table: string) =>
		`exists (select 1 from ${table} t where t.entry_id = e.id and t.clinic_id = e.clinic_id)`;
	const hasNotes = hasTable(db, "clinical_notes");
	const material = contractsWith("e.material_cents > 0");
	const followUps = contractsWith(linkedIn("follow_ups"));
	const notes = hasNotes ? contractsWith(linkedIn("clinical_notes")) : 0;
	const empty = contractsWith(`e.amount_cents = 0 and not ${linkedIn("receipts")}`);
	if (material + followUps + notes + empty === 0) return;
	throw new DomainError(
		"invalid",
		`Migração interrompida, nada foi gravado. Contratos com material: ${material}; com retorno: ${followUps}; com anotação clínica: ${notes}; sem valor: ${empty}.`,
	);
}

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
	assertContractsCanLeave(db);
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
