import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type { Db } from "./client.ts";

/** Applies every pending migration from the `drizzle/` folder. */
export function runMigrations(db: Db, migrationsFolder = "./drizzle"): void {
	migrate(db, { migrationsFolder });
}
