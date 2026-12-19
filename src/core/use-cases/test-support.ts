import { createDb, type Db } from "../../infra/db/client.ts";
import { runMigrations } from "../../infra/db/migrate.ts";
import { createRepositories } from "../../infra/db/repositories/index.ts";
import * as schema from "../../infra/db/schema.ts";
import { newId } from "../domain/id.ts";
import type { Repositories } from "../ports/index.ts";
import { type ClinicContext, resolveClinicContext } from "./context.ts";

/** The instant every test context is resolved at: 15/03/2027 in São Paulo. */
export const TEST_NOW = new Date("2027-03-15T15:00:00Z");

/**
 * Test harness for use cases: a real in-memory SQLite database with the real
 * migrations. Only invented data goes in here.
 */
export interface TestApp {
	db: Db;
	repos: Repositories;
	/** Creates a clinic with one owner and returns that owner's context. */
	seedClinic(slug: string, userId: string): Promise<ClinicContext>;
}

export function createTestApp(): TestApp {
	const db = createDb(":memory:");
	runMigrations(db);
	const repos = createRepositories(db);
	return {
		db,
		repos,
		async seedClinic(slug, userId) {
			const clinicId = newId();
			await db.insert(schema.clinics).values({
				id: clinicId,
				slug,
				name: `Clínica ${slug}`,
				timeZone: "America/Sao_Paulo",
				taxRateBps: 600,
				followUpAlertDays: 15,
			});
			await db.insert(schema.user).values({
				id: userId,
				name: `Pessoa ${userId}`,
				email: `${userId}@example.test`,
			});
			await db
				.insert(schema.memberships)
				.values({ id: newId(), clinicId, userId, role: "owner" });
			return resolveClinicContext(repos, {
				clinicSlug: slug,
				userId,
				now: TEST_NOW,
			});
		},
	};
}
