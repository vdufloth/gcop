import { and, eq } from "drizzle-orm";
import { clinicThemeOrDefault } from "../../../core/domain/clinic-theme.ts";
import { newId } from "../../../core/domain/id.ts";
import type { ClinicRepository } from "../../../core/ports/clinic.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { clinics, memberships, user } from "../schema.ts";

const clinicColumns = {
	id: clinics.id,
	slug: clinics.slug,
	name: clinics.name,
	timeZone: clinics.timeZone,
	taxRateBps: clinics.taxRateBps,
	followUpAlertDays: clinics.followUpAlertDays,
	theme: clinics.theme,
	transferDueDay: clinics.transferDueDay,
};

export function createClinicRepository(db: Db): ClinicRepository {
	return {
		async findBySlug(slug) {
			const [row] = await db
				.select(clinicColumns)
				.from(clinics)
				.where(eq(clinics.slug, slug));
			// A theme the app no longer offers is drawn as the default one.
			return row ? { ...row, theme: clinicThemeOrDefault(row.theme) } : null;
		},
		async listAll() {
			const rows = await db.select(clinicColumns).from(clinics);
			return rows.map((row) => ({ ...row, theme: clinicThemeOrDefault(row.theme) }));
		},
		async insert(clinic) {
			await rejecting("unique", "Já existe uma clínica com esse endereço.", () =>
				db.insert(clinics).values({ ...clinic, pastTransfersMarked: true }),
			);
		},
		async roleOf(clinicId, userId) {
			const [row] = await db
				.select({ role: memberships.role })
				.from(memberships)
				.where(and(eq(memberships.clinicId, clinicId), eq(memberships.userId, userId)));
			return row?.role ?? null;
		},
		async addMember(clinicId, userId, role) {
			const row = { id: newId(), clinicId, userId, role };
			await rejecting("unique", "Essa pessoa já tem acesso à clínica.", () =>
				db.insert(memberships).values(row),
			);
		},
		async updateSettings(clinicId, settings) {
			await db
				.update(clinics)
				.set({
					name: settings.name,
					taxRateBps: settings.taxRateBps,
					followUpAlertDays: settings.followUpAlertDays,
					theme: settings.theme,
					transferDueDay: settings.transferDueDay,
				})
				.where(eq(clinics.id, clinicId));
		},
		async arePastTransfersMarked(clinicId) {
			const [row] = await db
				.select({ marked: clinics.pastTransfersMarked })
				.from(clinics)
				.where(eq(clinics.id, clinicId));
			return row?.marked ?? false;
		},
		async setPastTransfersMarked(clinicId) {
			await db
				.update(clinics)
				.set({ pastTransfersMarked: true })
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
				.where(eq(memberships.clinicId, clinicId));
		},
		async listForUser(userId) {
			return db
				.select({ slug: clinics.slug, name: clinics.name })
				.from(memberships)
				.innerJoin(clinics, eq(clinics.id, memberships.clinicId))
				.where(eq(memberships.userId, userId));
		},
	};
}
