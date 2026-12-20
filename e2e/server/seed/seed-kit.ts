import { grantClinicAccess } from "../../../src/core/use-cases/clinic-access.ts";
import {
	type ClinicContext,
	resolveClinicContext,
} from "../../../src/core/use-cases/context.ts";
import { createPartner } from "../../../src/core/use-cases/partners.ts";
import { createPatient } from "../../../src/core/use-cases/patients.ts";
import { createPayer } from "../../../src/core/use-cases/payers.ts";
import { createPaymentMethod } from "../../../src/core/use-cases/payment-methods.ts";
import { createProcedure } from "../../../src/core/use-cases/procedures.ts";
import { createAccountRegistry } from "../../../src/infra/auth/accounts.ts";
import type { Db } from "../../../src/infra/db/client.ts";
import { createRepositories } from "../../../src/infra/db/repositories/index.ts";
import type { SuiteUser } from "../../support/accounts.ts";
import { SUITE_NOW } from "../../support/suite-env.ts";

/*
 * What every seed file builds on. Data is written through the real use cases,
 * never with SQL, so the seed cannot create a state the app would refuse.
 */

type Repos = ReturnType<typeof createRepositories>;

export interface SeedKit {
	repos: Repos;
	/**
	 * Gives `user` access to the clinic, creating both when they do not exist,
	 * and answers her context there, with "today" fixed at SUITE_NOW.
	 */
	openClinic(
		clinic: { slug: string; name: string },
		user: SuiteUser,
	): Promise<ClinicContext>;
}

/** Example: `const kit = createSeedKit(db, secret, password)`. */
export function createSeedKit(db: Db, secret: string, password: string): SeedKit {
	const repos = createRepositories(db);
	const accounts = createAccountRegistry(db, secret);
	return {
		repos,
		async openClinic(clinic, user) {
			await grantClinicAccess(
				{ repos, accounts },
				{ ...user, clinicSlug: clinic.slug, clinicName: clinic.name, role: "owner" },
				async () => password,
			);
			const userId = await accounts.findUserIdByEmail(user.email);
			if (!userId) {
				throw new Error(`Seed: no account for "${user.email}" after granting access.`);
			}
			return resolveClinicContext(repos, {
				clinicSlug: clinic.slug,
				userId,
				now: new Date(SUITE_NOW),
			});
		},
	};
}

/** Ids of the registrations a workshop clinic starts with. */
export interface WorkshopRegistry {
	partnerA: string;
	partnerB: string;
	cleaning: string;
	filling: string;
	pix: string;
	cash: string;
	payer: string;
	patientTeste: string;
	patientDois: string;
}

/** Registers a patient even when the name repeats; answers the id. */
export async function seedPatient(
	repos: Repos,
	context: ClinicContext,
	patient: Record<string, unknown>,
): Promise<string> {
	const created = await createPatient(repos, context, {
		...patient,
		allowDuplicate: true,
	});
	if (created.status !== "created") {
		throw new Error(
			`Seed: patient "${patient.name}" was not created (status ${created.status}).`,
		);
	}
	return created.id;
}

/**
 * The registrations every workshop clinic has: two partners (40% and 25%), two
 * procedures, two payment methods, a payer and two patients.
 *
 * Example: `const ids = await seedWorkshopRegistry(kit.repos, context)`.
 */
export async function seedWorkshopRegistry(
	repos: Repos,
	context: ClinicContext,
): Promise<WorkshopRegistry> {
	const partner = (name: string, commissionRateBps: number) =>
		createPartner(repos, context, { name, commissionRateBps });
	return {
		partnerA: (await partner("Parceira A", 4000)).id,
		partnerB: (await partner("Parceira B", 2500)).id,
		cleaning: (await createProcedure(repos, context, { name: "Limpeza" })).id,
		filling: (await createProcedure(repos, context, { name: "Restauração" })).id,
		pix: (await createPaymentMethod(repos, context, { name: "Pix" })).id,
		cash: (await createPaymentMethod(repos, context, { name: "Dinheiro" })).id,
		payer: (await createPayer(repos, context, { name: "Prefeitura Exemplo" })).id,
		patientTeste: await seedPatient(repos, context, {
			name: "Paciente Teste",
			guardianName: "Responsável Um",
			guardianPhone: "11987654321",
		}),
		patientDois: await seedPatient(repos, context, { name: "Paciente Dois" }),
	};
}
