import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import {
	landingAfterSignIn,
	listUserClinics,
} from "../core/use-cases/clinic-access.ts";
import { getClinicLogoVersion } from "../core/use-cases/clinic-logo.ts";
import { countOverdueFollowUps } from "../core/use-cases/follow-ups.ts";
import { listPartners } from "../core/use-cases/partners.ts";
import { listPayers } from "../core/use-cases/payers.ts";
import { listPaymentMethods } from "../core/use-cases/payment-methods.ts";
import { listProcedures } from "../core/use-cases/procedures.ts";
import { getMonthlySummary } from "../core/use-cases/summaries.ts";
import { clinicOnly } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { currentUser, repositories } from "./session.ts";

/**
 * Where "/" should send the visitor: their clinic, or the login page. Outside
 * a clinic, like `loginLanding` (the list `OUTSIDE_A_CLINIC` of
 * server-functions.test.ts): it reads nothing but the user's own memberships.
 */
export const resolveHome = createServerFn({ method: "GET" }).handler(async () => {
	const user = await currentUser();
	if (!user) throw redirect({ to: "/login" });
	const [first] = await listUserClinics(repositories(), user.id);
	return { clinicSlug: first?.slug ?? null };
});

/**
 * Where the login page sends the visitor: null without a session (show the
 * form), otherwise the page they had asked for (`/login?redirect=…`) when it is
 * a screen of one of their clinics, or `/`. Called by the login page on
 * opening (already signed in) and right after signing in. Outside a clinic
 * like `resolveHome`: it reads nothing but the user's own memberships. POST:
 * the address it checks stays out of access logs.
 */
export const loginLanding = createServerFn({ method: "POST" })
	.validator((received: unknown): { redirect: unknown } => ({
		redirect:
			typeof received === "object" && received !== null
				? (received as { redirect?: unknown }).redirect
				: undefined,
	}))
	.handler(async ({ data }): Promise<{ landing: string | null }> => {
		const user = await currentUser();
		if (!user) return { landing: null };
		return {
			landing: await landingAfterSignIn(repositories(), user.id, data.redirect),
		};
	});

export const getClinicShell = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		const repos = repositories();
		const [logoVersion, overdueFollowUps] = await Promise.all([
			getClinicLogoVersion(repos, context),
			countOverdueFollowUps(repos, context),
		]);
		return {
			clinic: {
				slug: context.clinic.slug,
				name: context.clinic.name,
				/** Null: no logo, the header shows the name (see `components/clinic-logo.tsx`). */
				logoVersion,
			},
			role: context.role,
			/** Names what this user keeps on the device (see `lib/device-choices.ts`). */
			userId: context.userId,
			/**
			 * The number on the menu's "Retornos" badge. The shell is read on every
			 * navigation and reload, so the badge follows what was just saved and is
			 * already in the page the server renders.
			 */
			overdueFollowUps,
		};
	});

/**
 * What forms and filters offer, with today's terms: loaded once by the clinic
 * layout and kept for a few minutes, instead of on every list change. Inactive
 * records come too (flagged): filters list them, pickers leave them out.
 */
export const getClinicOptions = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		const repos = repositories();
		const [partners, procedures, payers, paymentMethods] = await Promise.all([
			listPartners(repos, context),
			listProcedures(repos, context),
			listPayers(repos, context),
			listPaymentMethods(repos, context),
		]);
		return {
			today: context.today,
			taxRateBps: context.clinic.taxRateBps,
			partners,
			procedures,
			payers,
			paymentMethods,
		};
	});

export const getCurrentMonthSummary = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) =>
		getMonthlySummary(repositories(), context),
	);
