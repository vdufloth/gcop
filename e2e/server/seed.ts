/**
 * Fills an EMPTY database with the invented data of the browser suite.
 *
 *   node e2e/server/seed.ts --database <path> [--workshops]
 *
 * The database is always named on the command line. DATABASE_URL is ignored on
 * purpose: in this repository `mise` fills it from `.env`, which points at the
 * real data, so a seed that read it would write there by accident.
 *
 * It only ever writes to a database it creates: a file that already exists and
 * is not empty is refused before it is opened, so a real database named by
 * mistake is neither migrated nor touched. The password of the invented users
 * comes from GCOP_PASSWORD. --workshops also creates the clinics the specs
 * write to.
 */
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createDb } from "../../src/infra/db/client.ts";
import { runMigrations } from "../../src/infra/db/migrate.ts";
import { REPOSITORY_ROOT } from "../support/suite-env.ts";
import { seedAccountUsers } from "./seed/account-users.ts";
import { seedExampleClinics } from "./seed/example-clinic.ts";
import { createSeedKit } from "./seed/seed-kit.ts";
import { seedWorkshops } from "./seed/workshops.ts";

const USAGE = "Usage: node e2e/server/seed.ts --database <path> [--workshops]";

/** Invented; signs nothing that leaves the seeded database. */
const SEED_SECRET = "seed-only-secret-seed-only-secret-0000";

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

/** Whether there is already something at `path`: a database, or any other file. */
function holdsData(path: string): boolean {
	return existsSync(path) && statSync(path).size > 0;
}

const { values } = parseArgs({
	options: {
		database: { type: "string" },
		workshops: { type: "boolean", default: false },
	},
});
if (!values.database) fail(`${USAGE}\nDATABASE_URL is ignored: name the file.`);
const password = process.env.GCOP_PASSWORD;
if (!password) fail("Set GCOP_PASSWORD: the password of the invented users.");

const databasePath = resolve(values.database);
// Checked before the file is opened: opening would already create or migrate it.
if (holdsData(databasePath)) {
	fail(
		`Refusing to seed ${databasePath}: the file already exists and is not empty; expected the path of a database that does not exist yet.`,
	);
}
const db = createDb(databasePath);
runMigrations(db, resolve(REPOSITORY_ROOT, "drizzle"));

const kit = createSeedKit(db, SEED_SECRET, password);
await seedExampleClinics(kit);
if (values.workshops) {
	await seedWorkshops(kit);
	await seedAccountUsers(kit);
}
console.log(`Seeded ${databasePath}`);
