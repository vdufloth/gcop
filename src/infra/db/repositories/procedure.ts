import { and, asc, eq } from "drizzle-orm";
import type { ProcedureRepository } from "../../../core/ports/procedure.ts";
import type { Db } from "../client.ts";
import { procedures } from "../schema.ts";

const columns = {
	id: procedures.id,
	name: procedures.name,
	sortOrder: procedures.sortOrder,
	active: procedures.active,
};

export function createProcedureRepository(db: Db): ProcedureRepository {
	return {
		async list(clinicId) {
			return db
				.select(columns)
				.from(procedures)
				.where(eq(procedures.clinicId, clinicId))
				.orderBy(asc(procedures.sortOrder), asc(procedures.name));
		},
		async findById(clinicId, procedureId) {
			const [row] = await db
				.select(columns)
				.from(procedures)
				.where(and(eq(procedures.clinicId, clinicId), eq(procedures.id, procedureId)));
			return row ?? null;
		},
		async insert(clinicId, procedure) {
			await db.insert(procedures).values({ ...procedure, clinicId });
		},
		async update(clinicId, procedureId, changes) {
			await db
				.update(procedures)
				.set(changes)
				.where(and(eq(procedures.clinicId, clinicId), eq(procedures.id, procedureId)));
		},
	};
}
