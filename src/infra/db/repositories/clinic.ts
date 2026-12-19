import { and, asc, eq } from "drizzle-orm";
import type { ClinicRepository } from "../../../core/ports/clinic.ts";
import type { Db } from "../client.ts";
import { clinics, memberships, user } from "../schema.ts";

const clinicColumns = {
	id: clinics.id,
	slug: clinics.slug,
	name: clinics.name,
	timeZone: clinics.timeZone,
	taxRateBps: clinics.taxRateBps,
	followUpAlertDays: clinics.followUpAlertDays,
};

export function createClinicRepository(db: Db): ClinicRepository {
	return {
		async findBySlug(slug) {
			const [row] = await db
				.select(clinicColumns)
				.from(clinics)
				.where(eq(clinics.slug, slug));
			return row ?? null;
		},
		async findById(clinicId) {
			const [row] = await db
				.select(clinicColumns)
				.from(clinics)
				.where(eq(clinics.id, clinicId));
			return row ?? null;
		},
		async roleOf(clinicId, userId) {
			const [row] = await db
				.select({ role: memberships.role })
				.from(memberships)
				.where(and(eq(memberships.clinicId, clinicId), eq(memberships.userId, userId)));
			return row?.role ?? null;
		},
		async updateSettings(clinicId, settings) {
			await db
				.update(clinics)
				.set({
					name: settings.name,
					taxRateBps: settings.taxRateBps,
					followUpAlertDays: settings.followUpAlertDays,
				})
				.where(eq(clinics.id, clinicId));
		},
		async listMembers(clinicId) {
			return db
				.select({
					userId: user.id,
					name: user.name,
					email: user.email,
					role: memberships.role,
				})
				.from(memberships)
				.innerJoin(user, eq(user.id, memberships.userId))
				.where(eq(memberships.clinicId, clinicId))
				.orderBy(asc(user.name));
		},
	};
}
