/**
 * Creates a user and links it to a clinic (creating the clinic if needed).
 *
 *   node scripts/create-user.ts --email a@b.c --name "Nome" \
 *     --clinic slug [--clinic-name "Nome da clínica"] [--role owner|admin]
 *
 * The account, the clinic and the access are written in one transaction: when
 * something fails, nothing is left behind and the command can be run again.
 *
 * The password is read from GCOP_PASSWORD or asked on the terminal (without
 * echo); it is never taken from the command line, so it does not end up in
 * shell history. BETTER_AUTH_SECRET must be set, as for the app.
 */
import { parseArgs } from "node:util";
import { grantClinicAccess } from "../src/core/use-cases/clinic-access.ts";
import { createAccessStore } from "../src/infra/auth/accounts.ts";
import { createDb } from "../src/infra/db/client.ts";
import { runMigrations } from "../src/infra/db/migrate.ts";
import { readHiddenLine } from "./read-hidden-line.ts";
import { runCommand } from "./run-command.ts";

const USAGE =
	'Usage: node scripts/create-user.ts --email <email> --name "<name>" --clinic <slug> [--clinic-name "<name>"] [--role owner|admin]';

function readPassword(): Promise<string> {
	const fromEnv = process.env.GCOP_PASSWORD;
	if (fromEnv) return Promise.resolve(fromEnv);
	return readHiddenLine("Password (min. 10 characters): ");
}

const { values } = parseArgs({
	options: {
		email: { type: "string" },
		name: { type: "string" },
		clinic: { type: "string" },
		"clinic-name": { type: "string" },
		role: { type: "string", default: "owner" },
	},
});
if (!values.email || !values.name || !values.clinic) {
	console.error(USAGE);
	process.exit(1);
}

const db = createDb(process.env.DATABASE_URL ?? "./data/gcop.db");
runMigrations(db);

// Out here, so that a missing or short BETTER_AUTH_SECRET says so.
const store = createAccessStore(db, process.env.BETTER_AUTH_SECRET);

await runCommand(async () => {
	const result = await grantClinicAccess(
		store,
		{
			email: values.email,
			name: values.name,
			clinicSlug: values.clinic,
			clinicName: values["clinic-name"],
			role: values.role,
		},
		readPassword,
	);
	if (result.clinicCreated) console.log(`Clinic created: /${result.clinicSlug}`);
	if (result.accountCreated) console.log(`User created: ${result.email}`);
	console.log(
		result.accessGranted
			? `Access granted: ${result.email} -> /${result.clinicSlug}`
			: "User already has access to this clinic.",
	);
	return 0;
});
