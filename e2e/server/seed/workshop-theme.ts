import { saveClinicLogo } from "../../../src/core/use-cases/clinic-logo.ts";
import { updateClinicSettings } from "../../../src/core/use-cases/clinic-settings.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { MAIN_USER } from "../../support/accounts.ts";
import { pngFile } from "../../support/logo-files.ts";
import { BRAND_CLINICS, THEME_CLINICS } from "../../support/theme-clinics.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-tema" needs beyond the common registrations: the
 * other clinics of its pool (support/theme-clinics.ts), and one clinic per
 * theme with that theme chosen and, for some, a logo, for the login spec.
 *
 * Example: `await seedThemeWorkshop(kit, context, registry)`.
 */
export async function seedThemeWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {
	for (const clinic of THEME_CLINICS) {
		if (clinic.slug !== context.clinic.slug) await kit.openClinic(clinic, MAIN_USER);
	}
	for (const clinic of BRAND_CLINICS) {
		const brand = await kit.openClinic(clinic, MAIN_USER);
		await updateClinicSettings(kit.repos, brand, {
			name: clinic.name,
			taxRateBps: brand.clinic.taxRateBps,
			followUpAlertDays: brand.clinic.followUpAlertDays,
			theme: clinic.theme,
		});
		if (clinic.withLogo) {
			await saveClinicLogo(kit.repos, brand, { bytes: pngFile(240, 96, 0x40) });
		}
	}
}
