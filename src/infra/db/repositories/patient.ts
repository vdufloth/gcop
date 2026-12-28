import { and, asc, eq, gt, inArray, like, or, type SQL } from "drizzle-orm";
import { newId } from "../../../core/domain/id.ts";
import type { PatientRepository, PatientSearch } from "../../../core/ports/patient.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import {
	appointments,
	clinicalNotes,
	followUps,
	healthForms,
	patientGuardians,
	patients,
	toothRecords,
} from "../schema.ts";

const columns = {
	id: patients.id,
	name: patients.name,
	birthDate: patients.birthDate,
	guardianName: patients.guardianName,
	guardianPhone: patients.guardianPhone,
	notes: patients.notes,
	active: patients.active,
	version: patients.version,
};

const registrationColumns = {
	...columns,
	sex: patients.sex,
	cpf: patients.cpf,
	address: patients.address,
	addressNumber: patients.addressNumber,
	district: patients.district,
	city: patients.city,
	zipCode: patients.zipCode,
};

const guardianColumns = {
	relationship: patientGuardians.relationship,
	name: patientGuardians.name,
	profession: patientGuardians.profession,
	workplace: patientGuardians.workplace,
	cpf: patientGuardians.cpf,
	phone: patientGuardians.phone,
	email: patientGuardians.email,
	isContact: patientGuardians.isContact,
};

function searchConditions(clinicId: string, search: PatientSearch): SQL[] {
	const conditions: SQL[] = [eq(patients.clinicId, clinicId)];
	if (!search.includeInactive) conditions.push(eq(patients.active, true));
	// `searchTerm` comes from `searchKey`, so it has only [a-z0-9 ]: no LIKE
	// wildcards to escape, and the match is the same on any database.
	if (search.searchTerm !== "") {
		const term = `%${search.searchTerm}%`;
		conditions.push(
			or(
				like(patients.searchName, term),
				like(patients.guardianSearchName, term),
			) as SQL,
		);
	}
	if (search.after !== undefined) conditions.push(afterCondition(search.after));
	return conditions;
}

/** After `after` in the list order (normalized name, then id): the next page. */
function afterCondition(after: { searchName: string; id: string }): SQL {
	return or(
		gt(patients.searchName, after.searchName),
		and(eq(patients.searchName, after.searchName), gt(patients.id, after.id)),
	) as SQL;
}

export function createPatientRepository(db: Db): PatientRepository {
	const byId = (clinicId: string, patientId: string) =>
		and(eq(patients.clinicId, clinicId), eq(patients.id, patientId));

	const guardiansOf = (clinicId: string, patientId: string) =>
		and(
			eq(patientGuardians.clinicId, clinicId),
			eq(patientGuardians.patientId, patientId),
		);

	return {
		async search(clinicId, search) {
			return db
				.select(columns)
				.from(patients)
				.where(and(...searchConditions(clinicId, search)))
				.orderBy(asc(patients.searchName), asc(patients.id))
				.limit(search.limit);
		},
		async findById(clinicId, patientId) {
			const [row] = await db
				.select(columns)
				.from(patients)
				.where(byId(clinicId, patientId));
			return row ?? null;
		},
		async findRegistration(clinicId, patientId) {
			const [row] = await db
				.select(registrationColumns)
				.from(patients)
				.where(byId(clinicId, patientId));
			if (!row) return null;
			const guardians = await db
				.select(guardianColumns)
				.from(patientGuardians)
				.where(guardiansOf(clinicId, patientId))
				.orderBy(asc(patientGuardians.sortOrder));
			return { ...row, guardians };
		},
		async replaceGuardians(clinicId, patientId, guardians) {
			await db.delete(patientGuardians).where(guardiansOf(clinicId, patientId));
			if (guardians.length === 0) return;
			await db.insert(patientGuardians).values(
				guardians.map((guardian, sortOrder) => ({
					...guardian,
					id: newId(),
					clinicId,
					patientId,
					sortOrder,
				})),
			);
		},
		async findPageAnchor(clinicId, patientId) {
			const [row] = await db
				.select({ searchName: patients.searchName, id: patients.id })
				.from(patients)
				.where(byId(clinicId, patientId));
			return row ?? null;
		},
		async identitiesOf(clinicId, patientIds) {
			if (patientIds.length === 0) return [];
			return db
				.select({
					id: patients.id,
					guardianName: patients.guardianName,
					birthDate: patients.birthDate,
				})
				.from(patients)
				.where(
					and(eq(patients.clinicId, clinicId), inArray(patients.id, [...patientIds])),
				);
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
			await db.insert(patients).values({ ...patient, clinicId, version: 1 });
		},
		async update(clinicId, patientId, changes, expectedVersion) {
			const saved = await db
				.update(patients)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(and(byId(clinicId, patientId), eq(patients.version, expectedVersion)))
				.returning({ id: patients.id });
			return saved.length > 0;
		},
		async countLinks(clinicId, patientId) {
			const [appointmentCount, followUpCount, healthFormCount, noteCount, toothCount] =
				await Promise.all([
					db.$count(
						appointments,
						and(
							eq(appointments.clinicId, clinicId),
							eq(appointments.patientId, patientId),
						),
					),
					db.$count(
						followUps,
						and(eq(followUps.clinicId, clinicId), eq(followUps.patientId, patientId)),
					),
					db.$count(
						healthForms,
						and(
							eq(healthForms.clinicId, clinicId),
							eq(healthForms.patientId, patientId),
						),
					),
					db.$count(
						clinicalNotes,
						and(
							eq(clinicalNotes.clinicId, clinicId),
							eq(clinicalNotes.patientId, patientId),
						),
					),
					db.$count(
						toothRecords,
						and(
							eq(toothRecords.clinicId, clinicId),
							eq(toothRecords.patientId, patientId),
						),
					),
				]);
			return {
				appointments: appointmentCount,
				followUps: followUpCount,
				healthForms: healthFormCount,
				clinicalNotes: noteCount,
				toothRecords: toothCount,
			};
		},
		async delete(clinicId, patientId) {
			await rejecting(
				"foreignKey",
				"Este paciente tem atendimentos, retornos, fichas de saúde, anotações clínicas ou odontograma. Desative-o em vez de excluir.",
				() => db.delete(patients).where(byId(clinicId, patientId)),
			);
		},
	};
}
