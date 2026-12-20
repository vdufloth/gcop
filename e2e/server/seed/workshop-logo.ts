import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { MAIN_USER } from "../../support/accounts.ts";
import { LOGO_CLINICS } from "../../support/logo-files.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-logo" needs beyond the common registrations: the
 * other clinics of the logo pool (support/logo-files.ts says why there is more
 * than one). They hold nothing but the logo the spec uploads.
 *
 * Example: `await seedLogoWorkshop(kit, context, registry)`.
 */
export async function seedLogoWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {
	for (const clinic of LOGO_CLINICS) {
		if (clinic.slug !== context.clinic.slug) await kit.openClinic(clinic, MAIN_USER);
	}
}
