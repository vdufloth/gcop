import { CLINIC_DEFAULTS } from "../core/domain/clinic.ts";
import type { FollowUpStatus } from "../core/domain/follow-up.ts";
import { newId } from "../core/domain/id.ts";
import type { Repositories } from "../core/ports/index.ts";
import { type ClinicContext, resolveClinicContext } from "../core/use-cases/context.ts";
import { seedDefaultChart } from "../core/use-cases/expense-categories.ts";
import { createDb, type Db } from "../infra/db/client.ts";
import { runMigrations } from "../infra/db/migrate.ts";
import { createRepositories } from "../infra/db/repositories/index.ts";
import * as schema from "../infra/db/schema.ts";

/** The instant every test context is resolved at: 15/03/2027 in São Paulo. */
export const TEST_NOW = new Date("2027-03-15T15:00:00Z");

/**
 * Test harness for use cases: a real in-memory SQLite database with the real
 * migrations. Only invented data goes in here.
 *
 * It lives outside `core/` because it wires the real adapters; `core/` itself
 * never imports `infra/`.
 */
export interface TestApp {
	db: Db;
	repos: Repositories;
	/** Creates a clinic with one owner and returns that owner's context. */
	seedClinic(slug: string, userId: string): Promise<ClinicContext>;
	/**
	 * A follow-up written straight to the table (unscheduled unless `status`
	 * says otherwise); answers its id.
	 */
	seedFollowUp(
		clinicId: string,
		link: { patientId: string; appointmentId: string | null; status?: FollowUpStatus },
	): Promise<string>;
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
			await repos.clinics.insert({
				id: clinicId,
				slug,
				name: `Clínica ${slug}`,
				...CLINIC_DEFAULTS,
			});
			await seedDefaultChart(repos, clinicId);
			await db.insert(schema.user).values({
				id: userId,
				name: `Pessoa ${userId}`,
				email: `${userId}@example.test`,
			});
			await repos.clinics.addMember(clinicId, userId, "owner");
			return resolveClinicContext(repos, {
				clinicSlug: slug,
				userId,
				now: TEST_NOW,
			});
		},
		async seedFollowUp(clinicId, link) {
			const id = newId();
			await db
				.insert(schema.followUps)
				.values({ status: "unscheduled", ...link, id, clinicId, version: 1 });
			return id;
		},
	};
}
