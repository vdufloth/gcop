import { and, asc, eq } from "drizzle-orm";
import type { PartnerRepository } from "../../../core/ports/partner.ts";
import type { Db } from "../client.ts";
import { partners } from "../schema.ts";

const columns = {
	id: partners.id,
	name: partners.name,
	commissionRateBps: partners.commissionRateBps,
	active: partners.active,
};

export function createPartnerRepository(db: Db): PartnerRepository {
	return {
		async list(clinicId) {
			return db
				.select(columns)
				.from(partners)
				.where(eq(partners.clinicId, clinicId))
				.orderBy(asc(partners.name));
		},
		async findById(clinicId, partnerId) {
			const [row] = await db
				.select(columns)
				.from(partners)
				.where(and(eq(partners.clinicId, clinicId), eq(partners.id, partnerId)));
			return row ?? null;
		},
		async insert(clinicId, partner) {
			await db.insert(partners).values({ ...partner, clinicId });
		},
		async update(clinicId, partnerId, changes) {
			await db
				.update(partners)
				.set(changes)
				.where(and(eq(partners.clinicId, clinicId), eq(partners.id, partnerId)));
		},
	};
}
