import { and, asc, eq, like } from "drizzle-orm";
import type { PatientRepository } from "../../../core/ports/patient.ts";
import type { Db } from "../client.ts";
import { patients } from "../schema.ts";

const columns = {
	id: patients.id,
	name: patients.name,
	birthDate: patients.birthDate,
	guardianName: patients.guardianName,
	guardianPhone: patients.guardianPhone,
	notes: patients.notes,
	active: patients.active,
};

export function createPatientRepository(db: Db): PatientRepository {
	return {
		async search(clinicId, searchTerm, limit) {
			// `searchTerm` comes from `searchKey`, so it has only [a-z0-9 ]: no LIKE
			// wildcards to escape, and the match is the same on any database.
			return db
				.select(columns)
				.from(patients)
				.where(
					searchTerm === ""
						? eq(patients.clinicId, clinicId)
						: and(
								eq(patients.clinicId, clinicId),
								like(patients.searchName, `%${searchTerm}%`),
							),
				)
				.orderBy(asc(patients.searchName), asc(patients.id))
				.limit(limit);
		},
		async findById(clinicId, patientId) {
			const [row] = await db
				.select(columns)
				.from(patients)
				.where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)));
			return row ?? null;
		},
		async findBySearchName(clinicId, searchName) {
			return db
				.select(columns)
				.from(patients)
				.where(
					and(eq(patients.clinicId, clinicId), eq(patients.searchName, searchName)),
				)
				.orderBy(asc(patients.id));
		},
		async insert(clinicId, patient) {
			await db.insert(patients).values({ ...patient, clinicId });
		},
		async update(clinicId, patientId, changes) {
			await db
				.update(patients)
				.set(changes)
				.where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)));
		},
	};
}
