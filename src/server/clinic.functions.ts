import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { listUserClinics } from "../core/use-cases/clinic-access.ts";
import { getMonthlySummary } from "../core/use-cases/summaries.ts";
import { clinicOnly } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { currentUser, repositories } from "./session.ts";

/**
 * Where "/" should send the visitor: their clinic, or the login page. The only
 * server function outside a clinic: it reads nothing but the user's own
 * memberships.
 */
export const resolveHome = createServerFn({ method: "GET" }).handler(async () => {
	const user = await currentUser();
	if (!user) throw redirect({ to: "/login" });
	const [first] = await listUserClinics(repositories(), user.id);
	return { clinicSlug: first?.slug ?? null };
});

export const getClinicShell = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => ({
		clinic: { slug: context.clinic.slug, name: context.clinic.name },
		role: context.role,
	}));

export const getCurrentMonthSummary = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) =>
		getMonthlySummary(repositories(), context),
	);
