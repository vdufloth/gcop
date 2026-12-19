import { redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { monthOf, todayIn } from "../core/domain/dates.ts";
import { getYearlySummary } from "../core/use-cases/get-yearly-summary.ts";
import { getDb } from "../infra/db/client.ts";
import { clinics, memberships } from "../infra/db/schema.ts";
import { currentUser, repositories, requireClinicContext } from "./session.ts";

const clinicInput = z.object({ clinicSlug: z.string().min(1).max(80) });

/** Where "/" should send the visitor: their clinic, or the login page. */
export const resolveHome = createServerFn({ method: "GET" }).handler(async () => {
	const user = await currentUser();
	if (!user) throw redirect({ to: "/login" });
	const [first] = await getDb()
		.select({ slug: clinics.slug })
		.from(memberships)
		.innerJoin(clinics, eq(clinics.id, memberships.clinicId))
		.where(eq(memberships.userId, user.id))
		.orderBy(clinics.name)
		.limit(1);
	return { clinicSlug: first?.slug ?? null };
});

export const getClinicShell = createServerFn({ method: "GET" })
	.validator(clinicInput)
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return {
			clinic: { slug: context.clinic.slug, name: context.clinic.name },
			role: context.role,
		};
	});

export const getCurrentMonthSummary = createServerFn({ method: "GET" })
	.validator(clinicInput)
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		const month = monthOf(todayIn(context.clinic.timeZone));
		const year = await getYearlySummary(repositories(), context, {
			year: Number(month.slice(0, 4)),
		});
		const summary = year.find((item) => item.month === month);
		if (!summary) throw new Error(`No summary for ${month}`);
		return summary;
	});
