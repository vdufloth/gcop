import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.ts";

export type Db = ReturnType<typeof createDb>;

/** Opens (and creates, if needed) the SQLite database at `url`. */
export function createDb(url: string) {
	if (url !== ":memory:") mkdirSync(dirname(url), { recursive: true });
	const sqlite = new Database(url);
	sqlite.pragma("journal_mode = WAL");
	sqlite.pragma("foreign_keys = ON");
	sqlite.pragma("busy_timeout = 5000");
	return drizzle(sqlite, { schema });
}

let instance: Db | undefined;

/** Process-wide database, opened on first use from DATABASE_URL. */
export function getDb(): Db {
	instance ??= createDb(process.env.DATABASE_URL ?? "./data/gcop.db");
	return instance;
}
