import { z } from "zod";
import "./zod-setup.ts";
import { isClinicSlug } from "../domain/clinic.ts";
import type { ClinicTheme } from "../domain/clinic-theme.ts";
import { clinicOfReturnPath } from "../domain/return-path.ts";
import type { Repositories } from "../ports/index.ts";

/**
 * What the login page may show of a clinic before anyone signs in: its name,
 * theme and logo token. Nothing else, and nothing about patients. Anyone who
 * knows a clinic's address can see this much (accepted: it is the clinic's
 * public face).
 */
export interface ClinicBranding {
	name: string;
	theme: ClinicTheme;
	/** Null: no logo (the login shows the tooth). */
	logoToken: string | null;
}

/**
 * Where the clinic comes from: the page the visitor asked for
 * (`/login?redirect=/<slug>/…`) and the "last clinic" the browser remembers
 * (a cookie set on signing in). Both arrive as whatever the request carried.
 */
export const loginBrandingInput = z.object({
	redirect: z.unknown().optional(),
	lastClinic: z.unknown().optional(),
});

/**
 * The branding of the clinic the login is about: the clinic of the address
 * asked for when it exists, otherwise the last clinic signed in to, otherwise
 * null (a neutral login). An unknown slug answers null, the same as no slug.
 *
 * Example: `await loginBranding(repos, { redirect: "/exemplo/resumo" })` →
 * `{ name: "Clínica Exemplo", theme: "lavanda", logoToken: null }`.
 */
export async function loginBranding(
	repos: Pick<Repositories, "clinics" | "clinicLogos">,
	rawInput: unknown,
): Promise<ClinicBranding | null> {
	const { redirect, lastClinic } = loginBrandingInput.parse(rawInput ?? {});
	const candidates = [clinicOfReturnPath(redirect), lastClinic].filter(isClinicSlug);
	for (const slug of new Set(candidates)) {
		const clinic = await repos.clinics.findBySlug(slug);
		if (!clinic) continue;
		return {
			name: clinic.name,
			theme: clinic.theme,
			logoToken: await repos.clinicLogos.tokenOf(clinic.id),
		};
	}
	return null;
}
