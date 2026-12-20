import { z } from "zod";
import { EARLIEST_BIRTH_DATE, isIsoDate } from "../domain/dates.ts";
import { OPEN_FOLLOW_UP_STATUSES } from "../domain/follow-up.ts";
import { newId } from "../domain/id.ts";
import { normalizePhone } from "../domain/phone.ts";
import { searchKey, TEXT_LIMITS } from "../domain/text.ts";
import type { Patient, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	assertSameVersion,
	assertSaved,
	notesText,
	recordId,
	recordName,
	recordVersion,
} from "./shared.ts";

type Repos = Pick<Repositories, "patients">;
type WriteRepos = Pick<Repositories, "transaction">;

const NOT_FOUND = "Paciente não encontrado.";

/** How many patients a search returns at most. */
export const PATIENT_SEARCH_LIMIT = 50;

const patientFields = {
	name: recordName,
	birthDate: z
		.string({ error: "Data de nascimento inválida." })
		.nullish()
		.transform((value) => value || null)
		.refine(
			(value) => value === null || isIsoDate(value),
			"Data de nascimento inválida.",
		),
	guardianName: z
		.string({ error: "Nome do responsável inválido." })
		.trim()
		.max(
			TEXT_LIMITS.name,
			`O nome do responsável deve ter no máximo ${TEXT_LIMITS.name} caracteres.`,
		)
		.nullish()
		.transform((value) => value || null),
	/** WhatsApp of the guardian; any punctuation is accepted, digits are stored. */
	guardianPhone: z
		.string({ error: "WhatsApp inválido: informe o DDD e o número." })
		.trim()
		.nullish()
		.transform((value, issue) => {
			if (!value) return null;
			const digits = normalizePhone(value);
			if (!digits) {
				issue.addIssue({
					code: "custom",
					message: "WhatsApp inválido: informe o DDD e o número.",
				});
				return z.NEVER;
			}
			return digits;
		}),
	notes: notesText,
};

export const searchPatientsInput = z.object({
	query: z
		.string({ error: "Busca inválida." })
		.max(120, "Busca longa demais.")
		.default(""),
	/** The registry screen may list deactivated patients; pickers never do. */
	includeInactive: z.boolean({ error: "Filtro inválido." }).default(false),
});
export const getPatientInput = z.object({ id: recordId });
/** Set after the user saw the duplicate warning and chose to go on. */
const allowDuplicate = z.boolean({ error: "Confirmação inválida." }).default(false);
export const createPatientInput = z.object({ ...patientFields, allowDuplicate });
export const updatePatientInput = z.object({
	id: recordId,
	version: recordVersion,
	...patientFields,
	allowDuplicate,
});
export const setPatientActiveInput = z.object({
	id: recordId,
	active: activeFlag,
	/**
	 * When deactivating: also close the patient's open follow-ups as
	 * "Desistiu". Default: they stay open.
	 */
	closeFollowUps: z.boolean({ error: "Opção inválida." }).default(false),
});
export const deletePatientInput = z.object({ id: recordId });

export type SearchPatientsInput = z.input<typeof searchPatientsInput>;
export type CreatePatientInput = z.input<typeof createPatientInput>;
export type UpdatePatientInput = z.input<typeof updatePatientInput>;
export type SetPatientActiveInput = z.input<typeof setPatientActiveInput>;
export type DeletePatientInput = z.input<typeof deletePatientInput>;

export type CreatePatientResult =
	| { status: "created"; id: string; patient: Patient }
	/** Nothing was saved: same-name patients exist and the caller did not confirm. */
	| { status: "duplicate"; matches: Patient[] };

export type UpdatePatientResult =
	| { status: "updated" }
	/** Nothing was saved: the new name is another patient's and the caller did not confirm. */
	| { status: "duplicate"; matches: Patient[] };

/** A patient as its own page shows it. */
export interface PatientDetail extends Patient {
	/** Follow-ups still open (unscheduled or scheduled): deactivating asks about them. */
	openFollowUps: number;
	/** No entry and no follow-up points to it: it may be deleted, not only deactivated. */
	deletable: boolean;
}

function assertBirthDate(birthDate: string | null, context: ClinicContext): void {
	if (birthDate === null) return;
	if (birthDate > context.today) {
		throw new DomainError("invalid", "A data de nascimento não pode estar no futuro.");
	}
	if (birthDate < EARLIEST_BIRTH_DATE) {
		throw new DomainError(
			"invalid",
			"A data de nascimento não pode ser anterior a 1900.",
		);
	}
}

/**
 * Patients whose name contains the query, ignoring case and accents. An empty
 * query lists the first patients by name. Deactivated patients are left out
 * unless `includeInactive`. `hasMore` tells the list was cut.
 */
export async function searchPatients(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ patients: Patient[]; hasMore: boolean }> {
	const { query, includeInactive } = searchPatientsInput.parse(rawInput);
	const found = await repos.patients.search(context.clinic.id, {
		searchTerm: searchKey(query),
		includeInactive,
		limit: PATIENT_SEARCH_LIMIT + 1,
	});
	return {
		patients: found.slice(0, PATIENT_SEARCH_LIMIT),
		hasMore: found.length > PATIENT_SEARCH_LIMIT,
	};
}

async function isDeletable(
	repos: Repos,
	clinicId: string,
	id: string,
): Promise<boolean> {
	const links = await repos.patients.countLinks(clinicId, id);
	return links.entries === 0 && links.followUps === 0;
}

export async function getPatient(
	repos: Repos & Pick<Repositories, "followUps">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<PatientDetail> {
	const { id } = getPatientInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const patient = await repos.patients.findById(clinicId, id);
	if (!patient) throw new DomainError("not_found", NOT_FOUND);
	const [deletable, openFollowUps] = await Promise.all([
		isDeletable(repos, clinicId, id),
		repos.followUps.count(clinicId, {
			patientId: id,
			statuses: OPEN_FOLLOW_UP_STATUSES,
		}),
	]);
	return { ...patient, openFollowUps, deletable };
}

/**
 * Registers a patient. Two patients may share a name (siblings' names repeat,
 * and so do common names), so a duplicate is a warning, not an error: the
 * first call returns the matches, and the caller repeats it with
 * `allowDuplicate` to save anyway.
 */
export async function createPatient(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<CreatePatientResult> {
	const { allowDuplicate, ...input } = createPatientInput.parse(rawInput);
	assertBirthDate(input.birthDate, context);
	const clinicId = context.clinic.id;
	const searchName = searchKey(input.name);

	return repos.transaction(async (tx): Promise<CreatePatientResult> => {
		if (!allowDuplicate) {
			const matches = await tx.patients.findBySearchName(clinicId, searchName);
			if (matches.length > 0) return { status: "duplicate", matches };
		}
		const id = newId();
		const patient = { id, ...input, active: true };
		await tx.patients.insert(clinicId, { ...patient, searchName });
		return { status: "created", id, patient: { ...patient, version: 1 } };
	});
}

/**
 * Edits a patient. Renaming onto another patient's name warns like a create
 * does (`duplicate`, nothing saved) until repeated with `allowDuplicate`;
 * keeping the name never warns. `version` must be the one the caller loaded.
 */
export async function updatePatient(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<UpdatePatientResult> {
	const { id, version, allowDuplicate, ...changes } =
		updatePatientInput.parse(rawInput);
	assertBirthDate(changes.birthDate, context);
	const clinicId = context.clinic.id;
	const searchName = searchKey(changes.name);
	return repos.transaction(async (tx): Promise<UpdatePatientResult> => {
		const patient = await tx.patients.findById(clinicId, id);
		if (!patient) throw new DomainError("not_found", NOT_FOUND);
		assertSameVersion(patient.version, version);
		if (!allowDuplicate && searchName !== searchKey(patient.name)) {
			const found = await tx.patients.findBySearchName(clinicId, searchName);
			const matches = found.filter((match) => match.id !== id);
			if (matches.length > 0) return { status: "duplicate", matches };
		}
		const saved = await tx.patients.update(
			clinicId,
			id,
			{ ...changes, searchName },
			version,
		);
		assertSaved(saved);
		return { status: "updated" };
	});
}

/**
 * Deactivates or reactivates a patient. Inactive patients leave the pickers
 * and the default list, and stay on their entries. Their open follow-ups stay
 * open unless `closeFollowUps` is sent with the deactivation: then they are
 * marked "Desistiu" in the same transaction. Answers how many were closed.
 *
 * Example: `setPatientActive(repos, context, { id, active: false,
 * closeFollowUps: true })` → `{ closedFollowUps: 2 }`.
 */
export async function setPatientActive(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ closedFollowUps: number }> {
	const { id, active, closeFollowUps } = setPatientActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const patient = await tx.patients.findById(clinicId, id);
		if (!patient) throw new DomainError("not_found", NOT_FOUND);
		assertSaved(await tx.patients.update(clinicId, id, { active }, patient.version));
		if (active || !closeFollowUps) return { closedFollowUps: 0 };
		const closedFollowUps = await tx.followUps.closeOpenOf(clinicId, id, {
			from: OPEN_FOLLOW_UP_STATUSES,
			status: "dropped",
		});
		return { closedFollowUps };
	});
}

/**
 * Deletes a patient that has no entries and no follow-ups (a registration made
 * by mistake). With either, the patient can only be deactivated.
 */
export async function deletePatient(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = deletePatientInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const patient = await tx.patients.findById(clinicId, id);
		if (!patient) throw new DomainError("not_found", NOT_FOUND);
		if (!(await isDeletable(tx, clinicId, id))) {
			throw new DomainError(
				"invalid",
				"Este paciente tem lançamentos ou retornos. Desative-o em vez de excluir.",
			);
		}
		await tx.patients.delete(clinicId, id);
	});
}
