import { z } from "zod";
import { normalizeCpf } from "../domain/cpf.ts";
import {
	daysBetween,
	EARLIEST_BIRTH_DATE,
	type IsoDate,
	isIsoDate,
} from "../domain/dates.ts";
import { isEmailAddress } from "../domain/email.ts";
import {
	type FollowUpUrgency,
	OPEN_FOLLOW_UP_STATUSES,
	openUrgency,
} from "../domain/follow-up.ts";
import {
	filledGuardians,
	GUARDIAN_RELATIONSHIPS,
	type GuardianDetails,
	MAX_GUARDIANS,
} from "../domain/guardian.ts";
import { newId } from "../domain/id.ts";
import { normalizePhone } from "../domain/phone.ts";
import { searchKey, TEXT_LIMITS } from "../domain/text.ts";
import { normalizeZipCode } from "../domain/zip-code.ts";
import type { Patient, PatientRegistration, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	assertSameVersion,
	assertSaved,
	notesText,
	optionalDigits,
	optionalText,
	recordId,
	recordName,
	recordVersion,
	requiredId,
} from "./shared.ts";

type Repos = Pick<Repositories, "patients">;
type ListRepos = Pick<Repositories, "patients" | "appointments" | "followUps">;
type WriteRepos = Pick<Repositories, "transaction">;

const NOT_FOUND = "Paciente não encontrado.";

/** How many patients a page of a search holds. */
export const PATIENT_SEARCH_LIMIT = 50;
/** How many patients a picker offers while a name is typed. */
export const PATIENT_CHOICES_LIMIT = 8;

/** What every form of a patient asks for. */
const commonFields = {
	name: recordName,
	birthDate: z
		.string({ error: "Data de nascimento inválida." })
		.nullish()
		.transform((value) => value || null)
		.refine(
			(value) => value === null || isIsoDate(value),
			"Data de nascimento inválida.",
		),
	notes: notesText,
};

const guardianName = optionalText("O nome do responsável deve", TEXT_LIMITS.name);

/** The short registration: the contact's name and WhatsApp stand for the guardian. */
const quickFields = {
	...commonFields,
	guardianName,
	/** Any punctuation is accepted, digits are stored. */
	guardianPhone: optionalDigits(
		normalizePhone,
		"WhatsApp inválido: informe o DDD e o número.",
	),
};

const guardianInput = z.object({
	relationship: z.enum(GUARDIAN_RELATIONSHIPS, { error: "Parentesco inválido." }),
	name: guardianName,
	profession: optionalText("A profissão deve", TEXT_LIMITS.name),
	workplace: optionalText("O local de trabalho deve", TEXT_LIMITS.name),
	cpf: optionalDigits(normalizeCpf, "CPF do responsável inválido."),
	phone: optionalDigits(
		normalizePhone,
		"Celular do responsável inválido: informe o DDD e o número.",
	),
	email: optionalText("O e-mail deve", TEXT_LIMITS.email).refine(
		(value) => value === null || isEmailAddress(value),
		"E-mail do responsável inválido.",
	),
	isContact: z.boolean({ error: "Contato inválido." }).default(false),
});

/** The full registration, edited on the patient's own page. */
const registrationFields = {
	...commonFields,
	sex: z
		.enum(["", "female", "male"], { error: "Sexo inválido." })
		.nullish()
		.transform((value) => value || null),
	cpf: optionalDigits(normalizeCpf, "CPF do paciente inválido."),
	address: optionalText("O endereço deve", TEXT_LIMITS.name),
	addressNumber: optionalText("O número deve", TEXT_LIMITS.addressNumber),
	district: optionalText("O bairro deve", TEXT_LIMITS.name),
	city: optionalText("A cidade deve", TEXT_LIMITS.name),
	zipCode: optionalDigits(normalizeZipCode, "CEP inválido: são 8 números."),
	/**
	 * Every guardian, blank blocks included (they are dropped). Required: a
	 * caller that forgot it must not erase the ones registered.
	 */
	guardians: z
		.array(guardianInput, { error: "Informe os responsáveis." })
		.max(MAX_GUARDIANS, `São no máximo ${MAX_GUARDIANS} responsáveis.`)
		.refine(
			(guardians) => guardians.filter((each) => each.isContact).length <= 1,
			"Escolha só um responsável como contato.",
		)
		.transform((guardians) => filledGuardians(guardians)),
};

export const searchPatientsInput = z.object({
	query: z
		.string({ error: "Busca inválida." })
		.max(120, "Busca longa demais.")
		.default(""),
	/** The registry screen may list deactivated patients; pickers never do. */
	includeInactive: z.boolean({ error: "Filtro inválido." }).default(false),
	/** `nextCursor` of the previous page; absent for the first one. */
	after: requiredId("Página inválida.")
		.nullish()
		.transform((value) => value ?? null),
});
export const patientChoicesInput = z.object({
	query: z
		.string({ error: "Busca inválida." })
		.max(120, "Busca longa demais.")
		.default(""),
});
export const getPatientInput = z.object({ id: recordId });
/** Set after the user saw the duplicate warning and chose to go on. */
const allowDuplicate = z.boolean({ error: "Confirmação inválida." }).default(false);
export const createPatientInput = z.object({ ...quickFields, allowDuplicate });
export const updatePatientInput = z.object({
	id: recordId,
	version: recordVersion,
	...registrationFields,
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
export type SearchPatientChoicesInput = z.input<typeof patientChoicesInput>;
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

/** The open follow-up a patient is expected back for, the earliest one. */
export interface NextFollowUpView {
	/** Null when no open follow-up has a date yet. */
	dueDate: IsoDate | null;
	urgency: Exclude<FollowUpUrgency, "done">;
	/** Days until the due date; negative when overdue, null when undated. */
	daysRemaining: number | null;
}

/** A patient as the registry list shows it. */
export interface PatientListItem extends Patient {
	/** Date of the latest appointment up to today; null with none. */
	lastAppointment: IsoDate | null;
	/** Null without an open follow-up. */
	nextFollowUp: NextFollowUpView | null;
}

/** A page of a patient search. */
export interface PatientPage {
	patients: PatientListItem[];
	hasMore: boolean;
	/** What to send as `after` for the next page; null on the last one. */
	nextCursor: string | null;
}

/** A patient as its own page shows it. */
export interface PatientDetail extends PatientRegistration {
	/** Follow-ups still open (unscheduled or scheduled): deactivating asks about them. */
	openFollowUps: number;
	/** No appointment, follow-up or health form points to it: it may be deleted, not only deactivated. */
	deletable: boolean;
}

/** What the search by the guardian matches; null without a guardian. */
function guardianSearchName(guardianName: string | null): string | null {
	return guardianName === null ? null : searchKey(guardianName);
}

function assertBirthDate(birthDate: string | null, context: ClinicContext): void {
	if (birthDate === null) return;
	if (birthDate > context.today) {
		throw new DomainError(
			"invalid",
			"A data de nascimento não pode estar no futuro.",
			"birthDate",
		);
	}
	if (birthDate < EARLIEST_BIRTH_DATE) {
		throw new DomainError(
			"invalid",
			"A data de nascimento não pode ser anterior a 1900.",
			"birthDate",
		);
	}
}

/**
 * Patients whose name, or whose guardian's name, contains the query, ignoring
 * case and accents, by name, a page of `PATIENT_SEARCH_LIMIT` at a time. An
 * empty query lists everyone. Deactivated patients are left out unless
 * `includeInactive`. `after` is the `nextCursor` of the previous page (the id
 * of its last patient); an id of no patient of the clinic is refused.
 *
 * Each patient comes with the date of the latest appointment and the earliest
 * open follow-up, read for the whole page at once.
 *
 * Example: `searchPatients(repos, context, { query: "ana", after: page.nextCursor })`.
 */
export async function searchPatients(
	repos: ListRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<PatientPage> {
	const { query, includeInactive, after } = searchPatientsInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const found = await repos.patients.search(clinicId, {
		searchTerm: searchKey(query),
		includeInactive,
		limit: PATIENT_SEARCH_LIMIT + 1,
		after: await pageAnchor(repos, clinicId, after),
	});
	const page = found.slice(0, PATIENT_SEARCH_LIMIT);
	const hasMore = found.length > PATIENT_SEARCH_LIMIT;
	return {
		patients: await withActivity(repos, context, page),
		hasMore,
		nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
	};
}

/**
 * The active patients a picker offers for what was typed: those whose name or
 * guardian's name contains it (case and accents ignored), the first
 * `PATIENT_CHOICES_LIMIT` by name. Lighter than `searchPatients`: no pages and
 * no visits, since it runs as the name is typed.
 *
 * Example: `searchPatientChoices(repos, context, { query: "ana" })`.
 */
export async function searchPatientChoices(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<Patient[]> {
	const { query } = patientChoicesInput.parse(rawInput);
	return repos.patients.search(context.clinic.id, {
		searchTerm: searchKey(query),
		includeInactive: false,
		limit: PATIENT_CHOICES_LIMIT,
	});
}

/** Where the next page starts: the last patient of the previous one. */
async function pageAnchor(
	repos: Repos,
	clinicId: string,
	after: string | null,
): Promise<{ searchName: string; id: string } | undefined> {
	if (after === null) return undefined;
	const anchor = await repos.patients.findPageAnchor(clinicId, after);
	if (!anchor) throw new DomainError("invalid", "Página inválida. Busque de novo.");
	return anchor;
}

/** Adds the latest appointment and the next follow-up to a page of patients. */
async function withActivity(
	repos: ListRepos,
	context: ClinicContext,
	page: Patient[],
): Promise<PatientListItem[]> {
	const clinicId = context.clinic.id;
	const ids = page.map((patient) => patient.id);
	const [visits, followUps] = await Promise.all([
		repos.appointments.lastAppointments(clinicId, ids, context.today),
		repos.followUps.nextDueOf(clinicId, ids, OPEN_FOLLOW_UP_STATUSES),
	]);
	const lastVisit = new Map(visits.map((visit) => [visit.patientId, visit.date]));
	const nextDue = new Map(followUps.map((next) => [next.patientId, next.dueDate]));
	return page.map((patient) => ({
		...patient,
		lastAppointment: lastVisit.get(patient.id) ?? null,
		nextFollowUp: nextDue.has(patient.id)
			? nextFollowUpView(nextDue.get(patient.id) ?? null, context)
			: null,
	}));
}

function nextFollowUpView(
	dueDate: IsoDate | null,
	context: ClinicContext,
): NextFollowUpView {
	return {
		dueDate,
		urgency: openUrgency(dueDate, context.today, context.clinic.followUpAlertDays),
		daysRemaining: dueDate === null ? null : daysBetween(context.today, dueDate),
	};
}

async function isDeletable(
	repos: Repos,
	clinicId: string,
	id: string,
): Promise<boolean> {
	const links = await repos.patients.countLinks(clinicId, id);
	return Object.values(links).every((count) => count === 0);
}

export async function getPatient(
	repos: Repos & Pick<Repositories, "followUps">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<PatientDetail> {
	const { id } = getPatientInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const patient = await repos.patients.findRegistration(clinicId, id);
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

/** The guardian of a short registration: the contact, nobody said of which kind. */
function quickGuardians(name: string | null, phone: string | null): GuardianDetails[] {
	return filledGuardians([
		{
			relationship: "unknown",
			name,
			phone,
			profession: null,
			workplace: null,
			cpf: null,
			email: null,
			isContact: true,
		},
	]);
}

/** The copy of the contact kept on the patient, for lists, search and WhatsApp. */
function contactColumns(guardians: readonly GuardianDetails[]) {
	const contact = guardians.find((guardian) => guardian.isContact);
	const name = contact?.name ?? null;
	return {
		guardianName: name,
		guardianSearchName: guardianSearchName(name),
		guardianPhone: contact?.phone ?? null,
	};
}

/**
 * Registers a patient with the short form. Two patients may share a name (siblings' names repeat,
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
		await tx.patients.insert(clinicId, {
			...patient,
			searchName,
			guardianSearchName: guardianSearchName(input.guardianName),
		});
		const { guardianName, guardianPhone } = input;
		await tx.patients.replaceGuardians(
			clinicId,
			id,
			quickGuardians(guardianName, guardianPhone),
		);
		return { status: "created", id, patient: { ...patient, version: 1 } };
	});
}

/**
 * Saves the whole registration of a patient, guardians included (the ones not
 * sent are gone). Renaming onto another patient's name warns like a create
 * does (`duplicate`, nothing saved) until repeated with `allowDuplicate`;
 * keeping the name never warns. `version` must be the one the caller loaded.
 */
export async function updatePatient(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<UpdatePatientResult> {
	const { id, version, allowDuplicate, guardians, ...changes } =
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
			{ ...changes, searchName, ...contactColumns(guardians) },
			version,
		);
		assertSaved(saved);
		await tx.patients.replaceGuardians(clinicId, id, guardians);
		return { status: "updated" };
	});
}

/**
 * Deactivates or reactivates a patient. Inactive patients leave the pickers
 * and the default list, and stay on their appointments. Their open follow-ups stay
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
			closedOn: context.today,
		});
		return { closedFollowUps };
	});
}

/**
 * Deletes a patient that has no appointments, follow-ups, health forms, notes or tooth records (a
 * registration made by mistake). With any of them, the patient can only be deactivated.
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
				"Este paciente tem atendimentos, retornos, fichas de saúde, anotações clínicas ou odontograma. Desative-o em vez de excluir.",
			);
		}
		await tx.patients.delete(clinicId, id);
	});
}
