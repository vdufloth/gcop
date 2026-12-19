import { z } from "zod";
import { isIsoDate } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import { normalizePhone } from "../domain/phone.ts";
import { searchKey } from "../domain/text.ts";
import type { Patient, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { optionalText, recordId, recordName } from "./shared.ts";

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
		.max(120, "O nome do responsável deve ter no máximo 120 caracteres.")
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
	notes: optionalText,
};

export const searchPatientsInput = z.object({
	query: z
		.string({ error: "Busca inválida." })
		.max(120, "Busca longa demais.")
		.default(""),
});
export const getPatientInput = z.object({ id: recordId });
export const createPatientInput = z.object({
	...patientFields,
	/** Set after the user saw the duplicate warning and chose to go on. */
	allowDuplicate: z.boolean({ error: "Confirmação inválida." }).default(false),
});
export const updatePatientInput = z.object({ id: recordId, ...patientFields });

export type SearchPatientsInput = z.input<typeof searchPatientsInput>;
export type CreatePatientInput = z.input<typeof createPatientInput>;
export type UpdatePatientInput = z.input<typeof updatePatientInput>;

export type CreatePatientResult =
	| { status: "created"; id: string }
	/** Nothing was saved: same-name patients exist and the caller did not confirm. */
	| { status: "duplicate"; matches: Patient[] };

function assertNotInFuture(birthDate: string | null, context: ClinicContext): void {
	if (birthDate && birthDate > context.today) {
		throw new DomainError("invalid", "A data de nascimento não pode estar no futuro.");
	}
}

/**
 * Patients whose name contains the query, ignoring case and accents. An empty
 * query lists the first patients by name. `hasMore` tells the list was cut.
 */
export async function searchPatients(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ patients: Patient[]; hasMore: boolean }> {
	const { query } = searchPatientsInput.parse(rawInput);
	const found = await repos.patients.search(
		context.clinic.id,
		searchKey(query),
		PATIENT_SEARCH_LIMIT + 1,
	);
	return {
		patients: found.slice(0, PATIENT_SEARCH_LIMIT),
		hasMore: found.length > PATIENT_SEARCH_LIMIT,
	};
}

export async function getPatient(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<Patient> {
	const { id } = getPatientInput.parse(rawInput);
	const patient = await repos.patients.findById(context.clinic.id, id);
	if (!patient) throw new DomainError("not_found", NOT_FOUND);
	return patient;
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
	assertNotInFuture(input.birthDate, context);
	const clinicId = context.clinic.id;
	const searchName = searchKey(input.name);

	return repos.transaction(async (tx): Promise<CreatePatientResult> => {
		if (!allowDuplicate) {
			const matches = await tx.patients.findBySearchName(clinicId, searchName);
			if (matches.length > 0) return { status: "duplicate", matches };
		}
		const id = newId();
		await tx.patients.insert(clinicId, { id, ...input, searchName, active: true });
		return { status: "created", id };
	});
}

export async function updatePatient(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, ...changes } = updatePatientInput.parse(rawInput);
	assertNotInFuture(changes.birthDate, context);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const patient = await tx.patients.findById(clinicId, id);
		if (!patient) throw new DomainError("not_found", NOT_FOUND);
		await tx.patients.update(clinicId, id, {
			...changes,
			searchName: searchKey(changes.name),
		});
	});
}
