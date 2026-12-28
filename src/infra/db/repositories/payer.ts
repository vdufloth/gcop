import { and, asc, eq } from "drizzle-orm";
import { searchKey } from "../../../core/domain/text.ts";
import type { PayerRepository } from "../../../core/ports/payer.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { payers } from "../schema.ts";
import { withNameKey } from "./named-item.ts";

const DUPLICATE = "Já existe um pagador com esse nome.";

const columns = {
	id: payers.id,
	name: payers.name,
	notes: payers.notes,
	active: payers.active,
};

export function createPayerRepository(db: Db): PayerRepository {
	return {
		async list(clinicId) {
			return db
				.select(columns)
				.from(payers)
				.where(eq(payers.clinicId, clinicId))
				.orderBy(asc(payers.nameKey));
		},
		async findById(clinicId, payerId) {
			const [row] = await db
				.select(columns)
				.from(payers)
				.where(and(eq(payers.clinicId, clinicId), eq(payers.id, payerId)));
			return row ?? null;
		},
		async insert(clinicId, payer) {
			const row = { ...payer, clinicId, nameKey: searchKey(payer.name) };
			await rejecting("unique", DUPLICATE, () => db.insert(payers).values(row), "name");
		},
		async update(clinicId, payerId, changes) {
			await rejecting(
				"unique",
				DUPLICATE,
				() =>
					db
						.update(payers)
						.set(withNameKey(changes))
						.where(and(eq(payers.clinicId, clinicId), eq(payers.id, payerId))),
				"name",
			);
		},
	};
}
