import { and, asc, eq } from "drizzle-orm";
import type { PayerRepository } from "../../../core/ports/payer.ts";
import type { Db } from "../client.ts";
import { payers } from "../schema.ts";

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
				.orderBy(asc(payers.name));
		},
		async findById(clinicId, payerId) {
			const [row] = await db
				.select(columns)
				.from(payers)
				.where(and(eq(payers.clinicId, clinicId), eq(payers.id, payerId)));
			return row ?? null;
		},
		async insert(clinicId, payer) {
			await db.insert(payers).values({ ...payer, clinicId });
		},
		async update(clinicId, payerId, changes) {
			await db
				.update(payers)
				.set(changes)
				.where(and(eq(payers.clinicId, clinicId), eq(payers.id, payerId)));
		},
	};
}
