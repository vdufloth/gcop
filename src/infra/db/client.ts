import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { type ConnectionGate, createConnectionGate } from "./connection-gate.ts";
import * as schema from "./schema.ts";

/*
 * Everything that knows which database driver is in use lives in this file (and
 * in `errors.ts` and `migrate.ts`). A move to PostgreSQL rewrites them and
 * `schema.ts`; repositories and everything above stay as they are.
 */

export type Db = ReturnType<typeof createDb>;

const gates = new WeakMap<Db, ConnectionGate>();

/** Opens (and creates, if needed) the SQLite database at `url`. */
export function createDb(url: string) {
	if (url !== ":memory:") mkdirSync(dirname(url), { recursive: true });
	const sqlite = new Database(url);
	sqlite.pragma("journal_mode = WAL");
	sqlite.pragma("foreign_keys = ON");
	sqlite.pragma("busy_timeout = 5000");
	const db = drizzle(sqlite, { schema });
	gates.set(db, createConnectionGate());
	return db;
}

function gateOf(db: Db): ConnectionGate {
	const gate = gates.get(db);
	if (!gate) throw new Error("Unknown database: expected one opened with createDb()");
	return gate;
}

/**
 * Runs work that queries `db` outside a transaction, keeping it out of any
 * transaction open on the same connection. Repositories already do this for
 * every method; it is exported for the code that queries the database without
 * them (the authentication library).
 *
 * Example: `await withConnection(db, () => auth.handler(request))`.
 */
export function withConnection<T>(db: Db, work: () => Promise<T>): Promise<T> {
	return gateOf(db).shared(work);
}

/**
 * Runs `work` in a database transaction: commits when it resolves, rolls back
 * when it throws. Transactions run one at a time and nothing else touches the
 * connection meanwhile; `work` must query `db` directly, not through
 * `withConnection`.
 *
 * The driver's own `db.transaction()` cannot be used: better-sqlite3 is
 * synchronous and commits before an async callback finishes
 * (drizzle-team/drizzle-orm#1723). On PostgreSQL this function becomes
 * `db.transaction(work)` on a pooled connection.
 *
 * Example: `await withTransaction(db, async () => { await db.insert(...); })`.
 */
export function withTransaction<T>(db: Db, work: () => Promise<T>): Promise<T> {
	const sqlite = db.$client;
	return gateOf(db).exclusive(async () => {
		// IMMEDIATE takes the write lock now, so the transaction cannot fail
		// halfway because another process started writing first.
		sqlite.exec("BEGIN IMMEDIATE");
		try {
			const result = await work();
			sqlite.exec("COMMIT");
			return result;
		} catch (error) {
			if (sqlite.inTransaction) sqlite.exec("ROLLBACK");
			throw error;
		}
	});
}

let instance: Db | undefined;

/** Process-wide database, opened on first use from DATABASE_URL. */
export function getDb(): Db {
	instance ??= createDb(process.env.DATABASE_URL ?? "./data/gcop.db");
	return instance;
}

/** Whether the database answers a trivial query. Never throws. */
export async function pingDb(db: Db = getDb()): Promise<boolean> {
	try {
		db.$client.prepare("select 1").get();
		return true;
	} catch {
		return false;
	}
}
