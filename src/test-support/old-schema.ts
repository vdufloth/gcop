import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDb, type Db } from "../infra/db/client.ts";
import { runMigrations } from "../infra/db/migrate.ts";

interface Journal {
	entries: { idx: number; tag: string }[];
}

/**
 * An in-memory database as it was right after the migration `lastTag`, to test
 * what a later migration does to the data already there.
 *
 * Example: `const db = databaseAt("0007_tooth_records")`, insert old rows, then
 * `runMigrations(db)`.
 */
export function databaseAt(lastTag: string): Db {
	const folder = mkdtempSync(join(tmpdir(), "gcop-migrations-"));
	cpSync("./drizzle", folder, { recursive: true });
	const path = join(folder, "meta", "_journal.json");
	const journal = JSON.parse(readFileSync(path, "utf8")) as Journal;
	const last = journal.entries.findIndex((entry) => entry.tag === lastTag);
	if (last < 0) throw new Error(`Unknown migration: ${lastTag}`);
	const entries = journal.entries.slice(0, last + 1);
	writeFileSync(path, JSON.stringify({ ...journal, entries }));
	const db = createDb(":memory:");
	runMigrations(db, folder);
	return db;
}
