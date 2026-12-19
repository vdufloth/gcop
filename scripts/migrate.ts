/** Applies pending migrations. Usage: node scripts/migrate.ts */
import { createDb } from "../src/infra/db/client.ts";
import { runMigrations } from "../src/infra/db/migrate.ts";

const url = process.env.DATABASE_URL ?? "./data/gcop.db";
runMigrations(createDb(url));
console.log(`Migrations applied to ${url}`);
