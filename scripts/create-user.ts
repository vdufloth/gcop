/**
 * Creates a user and links it to a clinic (creating the clinic if needed).
 *
 *   node scripts/create-user.ts --email a@b.c --name "Nome" \
 *     --clinic slug [--clinic-name "Nome da clínica"] [--role owner|admin]
 *
 * The password is read from GCOP_PASSWORD or asked on the terminal; it is
 * never taken from the command line, so it does not end up in shell history.
 */
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { and, eq } from "drizzle-orm";
import { newId } from "../src/core/domain/id.ts";
import { createAuth } from "../src/infra/auth/auth.ts";
import { createDb } from "../src/infra/db/client.ts";
import { runMigrations } from "../src/infra/db/migrate.ts";
import { clinics, memberships, user } from "../src/infra/db/schema.ts";

const { values } = parseArgs({
	options: {
		email: { type: "string" },
		name: { type: "string" },
		clinic: { type: "string" },
		"clinic-name": { type: "string" },
		role: { type: "string", default: "owner" },
	},
});

const { email, name, clinic: slug } = values;
const role = values.role;
if (!email || !name || !slug || (role !== "owner" && role !== "admin")) {
	console.error(
		'Usage: node scripts/create-user.ts --email <email> --name "<name>" --clinic <slug> [--clinic-name "<name>"] [--role owner|admin]',
	);
	process.exit(1);
}
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
	console.error("The clinic slug must use lowercase letters, digits and hyphens.");
	process.exit(1);
}

async function readPassword(): Promise<string> {
	if (process.env.GCOP_PASSWORD) return process.env.GCOP_PASSWORD;
	const prompt = createInterface({ input: process.stdin, output: process.stdout });
	const answer = await prompt.question("Password (min. 10 characters): ");
	prompt.close();
	return answer;
}

const db = createDb(process.env.DATABASE_URL ?? "./data/gcop.db");
runMigrations(db);

let [clinic] = await db.select().from(clinics).where(eq(clinics.slug, slug));
if (!clinic) {
	[clinic] = await db
		.insert(clinics)
		.values({
			id: newId(),
			slug,
			name: values["clinic-name"] ?? slug,
			timeZone: "America/Sao_Paulo",
			taxRateBps: 600,
			followUpAlertDays: 15,
		})
		.returning();
	console.log(`Clinic created: /${slug}`);
}
if (!clinic) throw new Error("Could not create the clinic.");

let [account] = await db.select().from(user).where(eq(user.email, email));
if (!account) {
	const auth = createAuth({ db, allowSignUp: true });
	const created = await auth.api.signUpEmail({
		body: { email, name, password: await readPassword() },
	});
	[account] = await db.select().from(user).where(eq(user.id, created.user.id));
	console.log(`User created: ${email}`);
}
if (!account) throw new Error("Could not create the user.");

const [membership] = await db
	.select()
	.from(memberships)
	.where(and(eq(memberships.clinicId, clinic.id), eq(memberships.userId, account.id)));
if (membership) {
	console.log("User already has access to this clinic.");
} else {
	await db
		.insert(memberships)
		.values({ id: newId(), clinicId: clinic.id, userId: account.id, role });
	console.log(`Access granted: ${email} -> /${slug} (${role})`);
}
