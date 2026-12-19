/**
 * Creates a user and links it to a clinic (creating the clinic if needed).
 *
 *   node scripts/create-user.ts --email a@b.c --name "Nome" \
 *     --clinic slug [--clinic-name "Nome da clínica"] [--role owner|admin]
 *
 * The password is read from GCOP_PASSWORD or asked on the terminal (without
 * echo); it is never taken from the command line, so it does not end up in
 * shell history. BETTER_AUTH_SECRET must be set, as for the app.
 */
import { parseArgs } from "node:util";
import { ZodError } from "zod";
import { grantClinicAccess } from "../src/core/use-cases/clinic-access.ts";
import { DomainError } from "../src/core/use-cases/context.ts";
import { createAccountRegistry } from "../src/infra/auth/accounts.ts";
import { createDb } from "../src/infra/db/client.ts";
import { runMigrations } from "../src/infra/db/migrate.ts";
import { createRepositories } from "../src/infra/db/repositories/index.ts";
import { readHiddenLine } from "./read-hidden-line.ts";

const USAGE =
	'Usage: node scripts/create-user.ts --email <email> --name "<name>" --clinic <slug> [--clinic-name "<name>"] [--role owner|admin]';

function readPassword(): Promise<string> {
	const fromEnv = process.env.GCOP_PASSWORD;
	if (fromEnv) return Promise.resolve(fromEnv);
	return readHiddenLine("Password (min. 10 characters): ");
}

/** A message for mistakes the operator can fix; `null` for anything else. */
function operatorMessage(error: unknown): string | null {
	if (error instanceof DomainError) return error.message;
	if (error instanceof ZodError) return error.issues[0]?.message ?? USAGE;
	return null;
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

try {
	const result = await grantClinicAccess(
		{
			repos: createRepositories(db),
			accounts: createAccountRegistry(db, process.env.BETTER_AUTH_SECRET),
		},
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
} catch (error) {
	const message = operatorMessage(error);
	if (message === null) throw error;
	console.error(message);
	process.exit(1);
}
