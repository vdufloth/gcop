import { and, asc, eq } from "drizzle-orm";
import { searchKey } from "../../../core/domain/text.ts";
import type { PartnerRepository } from "../../../core/ports/partner.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { partners } from "../schema.ts";
import { withNameKey } from "./named-item.ts";

const DUPLICATE = "Já existe um parceiro com esse nome.";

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
				.orderBy(asc(partners.nameKey));
		},
		async findById(clinicId, partnerId) {
			const [row] = await db
				.select(columns)
				.from(partners)
				.where(and(eq(partners.clinicId, clinicId), eq(partners.id, partnerId)));
			return row ?? null;
		},
		async insert(clinicId, partner) {
			const row = { ...partner, clinicId, nameKey: searchKey(partner.name) };
			await rejecting(
				"unique",
				DUPLICATE,
				() => db.insert(partners).values(row),
				"name",
			);
		},
		async update(clinicId, partnerId, changes) {
			await rejecting(
				"unique",
				DUPLICATE,
				() =>
					db
						.update(partners)
						.set(withNameKey(changes))
						.where(and(eq(partners.clinicId, clinicId), eq(partners.id, partnerId))),
				"name",
			);
		},
	};
}
