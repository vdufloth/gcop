import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import {
	getRequest,
	setResponseHeader,
	setResponseStatus,
} from "@tanstack/react-start/server";
import { publicLogoPath } from "../core/domain/logo.ts";
import { listUserClinics, signInLanding } from "../core/use-cases/clinic-access.ts";
import { loginBranding } from "../core/use-cases/clinic-branding.ts";
import { getClinicLogoToken } from "../core/use-cases/clinic-logo.ts";
import { getOwnAccount } from "../core/use-cases/clinic-settings.ts";
import { countOverdueFollowUps } from "../core/use-cases/follow-ups.ts";
import { countPendingInvoices } from "../core/use-cases/invoices.ts";
import { listPartners } from "../core/use-cases/partners.ts";
import { listPayers } from "../core/use-cases/payers.ts";
import { listPaymentMethods } from "../core/use-cases/payment-methods.ts";
import { listProcedures } from "../core/use-cases/procedures.ts";
import { clinicOnly } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { readLastClinic, rememberLastClinic } from "./last-clinic.ts";
import { takePublicRequest } from "./public-request-limit.ts";
import { currentUser, repositories } from "./session.ts";
import { readSidebarOpen } from "./sidebar-state.ts";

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

/** The `redirect` of `/login?redirect=…`, as the request carried it. */
function redirectOf(received: unknown): { redirect: unknown } {
	return {
		redirect:
			typeof received === "object" && received !== null
				? (received as { redirect?: unknown }).redirect
				: undefined,
	};
}

/**
 * Where the login page sends the visitor: null without a session (show the
 * form), otherwise the page they had asked for (`/login?redirect=…`) when it is
 * a screen of one of their clinics, or `/`. Called by the login page on
 * opening (already signed in) and right after signing in; it also remembers
 * the clinic that landing opens (the "last clinic" cookie, `last-clinic.ts`).
 * Outside a clinic like `resolveHome`: it reads nothing but the user's own
 * memberships. POST: the address it checks stays out of access logs.
 */
export const loginLanding = createServerFn({ method: "POST" })
	.validator(redirectOf)
	.handler(async ({ data }): Promise<{ landing: string | null }> => {
		const user = await currentUser();
		if (!user) return { landing: null };
		const { landing, clinicSlug } = await signInLanding(
			repositories(),
			user.id,
			data.redirect,
		);
		if (clinicSlug !== null) rememberLastClinic(clinicSlug);
		return { landing };
	});

/**
 * What the login page shows before anyone signs in: the name, logo and theme
 * of the clinic of the page asked for (`redirect`) or of the last clinic this
 * browser signed in to; null for a neutral login (no clinic, or an unknown
 * one). Outside a clinic, and without a session on purpose: it answers only
 * the clinic's public face. POST, like `loginLanding`.
 *
 * Limited per client address (`public-request-limit.ts`), so nobody can sweep
 * slugs. Over the limit it answers 429 with `Retry-After` and the neutral
 * login (null): the page still works, and the answer says nothing about the
 * slug.
 */
export const getLoginBranding = createServerFn({ method: "POST" })
	.validator(redirectOf)
	.handler(async ({ data }) => {
		const verdict = takePublicRequest("login-branding", getRequest().headers);
		if (!verdict.allowed) {
			setResponseStatus(429);
			setResponseHeader("Retry-After", String(verdict.retryAfterSeconds));
			return null;
		}
		const branding = await loginBranding(repositories(), {
			redirect: data.redirect,
			lastClinic: readLastClinic(),
		});
		if (branding === null) return null;
		return {
			name: branding.name,
			theme: branding.theme,
			logoUrl: branding.logoToken === null ? null : publicLogoPath(branding.logoToken),
		};
	});

export const getClinicShell = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		const repos = repositories();
		const [logoToken, overdueFollowUps, pendingInvoices, account] = await Promise.all([
			getClinicLogoToken(repos, context),
			countOverdueFollowUps(repos, context),
			countPendingInvoices(repos, context),
			getOwnAccount(repos, context),
		]);
		return {
			clinic: {
				slug: context.clinic.slug,
				name: context.clinic.name,
				/** Null: no logo, the header shows the name (see `components/clinic-logo.tsx`). */
				logoUrl: logoToken === null ? null : publicLogoPath(logoToken),
				/** Set on `<html>` by the root, already in the server's HTML (no flash). */
				theme: context.clinic.theme,
			},
			role: context.role,
			/** Names what this user keeps on the device (see `lib/device-choices.ts`). */
			userId: context.userId,
			/** Who is signed in, for the account menu. */
			userName: account.name,
			/** Already filled in when the session ends and they sign in again. */
			userEmail: account.email,
			/** How this device left the sidebar: already right in the server's HTML. */
			sidebarOpen: readSidebarOpen(),
			/**
			 * The number on the menu's "Retornos" badge. The shell is read on every
			 * navigation and reload, so the badge follows what was just saved and is
			 * already in the page the server renders.
			 */
			overdueFollowUps,
			/** The grey number beside "Notas fiscais": the same as "Notas a emitir". */
			pendingInvoices,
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
