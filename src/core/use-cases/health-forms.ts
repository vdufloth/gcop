import { z } from "zod";
import { normalizeCpf } from "../domain/cpf.ts";
import { clockIn, formatDate, type IsoDate, todayIn } from "../domain/dates.ts";
import {
	GUARDIAN_RELATIONSHIPS,
	type GuardianRelationship,
} from "../domain/guardian.ts";
import {
	healthAlerts,
	PRIVATE_QUESTIONS,
	unansweredAlerts,
} from "../domain/health-form/alerts.ts";
import {
	type AnswerChange,
	type Answers,
	carriedAnswers,
	changedAnswers,
	cleanAnswers,
	tooLongAnswer,
} from "../domain/health-form/answers.ts";
import {
	CURRENT_QUESTIONNAIRE,
	questionnaireOf,
} from "../domain/health-form/questionnaire.ts";
import { newId } from "../domain/id.ts";
import { TEXT_LIMITS } from "../domain/text.ts";
import type {
	FormIdentity,
	HealthForm,
	HealthFormStatus,
	PatientRegistration,
	Repositories,
	Respondent,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertRecordDate,
	assertSameVersion,
	assertSaved,
	isoDate,
	linkable,
	optionalDigits,
	optionalText,
	recordId,
	recordVersion,
} from "./shared.ts";

type Repos = Pick<Repositories, "healthForms" | "patients">;
type WriteRepos = Pick<Repositories, "transaction">;

const NOT_FOUND = "Ficha não encontrada.";
const LOCKED = "Ficha concluída não pode ser alterada. Crie outra para atualizar.";

const answersInput = z.record(
	z.string().max(64, "Resposta inválida."),
	z.union(
		[
			// Far above the limit of an answer, which `saveHealthForm` checks by name.
			z.string().max(20_000),
			z.array(z.string().max(64)).max(30),
		],
		{ error: "Resposta inválida ou longa demais." },
	),
	{ error: "Respostas inválidas." },
);

const respondentInput = z.object({
	name: optionalText("O nome de quem respondeu deve", TEXT_LIMITS.name),
	relationship: z
		.enum(["", ...GUARDIAN_RELATIONSHIPS], { error: "Parentesco inválido." })
		.nullish()
		.transform(knownRelationship),
	rg: optionalText("O RG deve", TEXT_LIMITS.identityDocument),
	cpf: optionalDigits(normalizeCpf, "CPF de quem respondeu inválido."),
});

export const patientHealthInput = z.object({ patientId: recordId });
export const healthFormInput = z.object({ id: recordId });
export const saveHealthFormInput = z.object({
	id: recordId,
	version: recordVersion,
	date: isoDate,
	answers: answersInput,
	reviewedSections: z.array(z.string().max(64), { error: "Seção inválida." }).max(30),
	respondent: respondentInput,
});
export const completeHealthFormInput = z.object({
	id: recordId,
	version: recordVersion,
});
export const archiveHealthFormInput = z.object({
	id: recordId,
	version: recordVersion,
	/** False takes back a mark made by mistake. */
	archived: z.boolean({ error: "Opção inválida." }),
});

export type PatientHealthInput = z.input<typeof patientHealthInput>;
export type HealthFormInput = z.input<typeof healthFormInput>;
export type SaveHealthFormInput = z.input<typeof saveHealthFormInput>;
export type CompleteHealthFormInput = z.input<typeof completeHealthFormInput>;
export type ArchiveHealthFormInput = z.input<typeof archiveHealthFormInput>;

/** When a form was completed, in the clinic's time zone. */
export interface Completion {
	date: IsoDate;
	/** "14:05". */
	time: string;
}

/** A form as the patient's list shows it. */
export interface HealthFormSummary {
	id: string;
	date: IsoDate;
	status: HealthFormStatus;
	version: number;
	archivedOn: IsoDate | null;
	respondent: Pick<Respondent, "name" | "relationship">;
	/** Only when another completed form has the same date: it tells them apart. */
	completion: Completion | null;
	reviewedCount: number;
	sectionCount: number;
	/** The completed form it started from, and what is different from it. */
	previous: {
		date: IsoDate;
		changes: AnswerChange[];
		/** Something changed that only the form itself tells (`PRIVATE_QUESTIONS`). */
		hasPrivateChange: boolean;
	} | null;
}

/** What the latest completed form warns about; null while there is none. */
export interface HealthWarnings {
	/** The form that says so, to read the whole of it. */
	formId: string;
	formDate: IsoDate;
	alerts: string[];
	/** What was not answered: without alerts, nothing is known about these. */
	unanswered: string[];
}

export interface PatientHealth {
	forms: HealthFormSummary[];
	warnings: HealthWarnings | null;
}

/** A form as its own page, the paper and the editor show it. */
export interface HealthFormDetail extends Omit<HealthForm, "identity" | "completedAt"> {
	completion: Completion | null;
	/** The registration on completion; of a draft, the current one. */
	identity: FormIdentity;
	alerts: string[];
	unansweredAlerts: string[];
	previous: { date: IsoDate; questionnaireVersion: number; answers: Answers } | null;
}

/** The latest completed form, by its date; the list comes newest first. */
function latestCompleted(forms: readonly HealthForm[]): HealthForm | undefined {
	return forms.find((form) => form.status === "completed");
}

function warningsOf(form: HealthForm): Pick<HealthWarnings, "alerts" | "unanswered"> {
	const { questionnaire, answers } = readable(form);
	return {
		alerts: healthAlerts(questionnaire, answers),
		unanswered: unansweredAlerts(questionnaire, answers),
	};
}

function readable(form: HealthForm) {
	return {
		questionnaire: questionnaireOf(form.questionnaireVersion),
		answers: form.answers,
	};
}

function completionOf(
	{ completedAt }: HealthForm,
	{ clinic: { timeZone } }: ClinicContext,
): Completion | null {
	if (completedAt === null) return null;
	return { date: todayIn(timeZone, completedAt), time: clockIn(timeZone, completedAt) };
}

/** Whether another completed form has the date of this one. */
function isDateShared(form: HealthForm, forms: readonly HealthForm[]): boolean {
	return forms.some(
		(each) =>
			each.id !== form.id && each.status === "completed" && each.date === form.date,
	);
}

function summaryOf(
	form: HealthForm,
	forms: readonly HealthForm[],
	context: ClinicContext,
): HealthFormSummary {
	// A paper of an earlier day may be typed in later: nothing "changed since" then.
	const previous = forms.find(
		(each) => each.id === form.previousFormId && each.date <= form.date,
	);
	const { sections } = questionnaireOf(form.questionnaireVersion);
	return {
		id: form.id,
		date: form.date,
		status: form.status,
		version: form.version,
		archivedOn: form.archivedOn,
		respondent: {
			name: form.respondent.name,
			relationship: form.respondent.relationship,
		},
		completion: isDateShared(form, forms) ? completionOf(form, context) : null,
		reviewedCount: form.reviewedSections.length,
		sectionCount: sections.length,
		previous: previous ? changesSince(previous, form) : null,
	};
}

function changesSince(
	previous: HealthForm,
	form: HealthForm,
): HealthFormSummary["previous"] {
	const all = changedAnswers(readable(previous), readable(form));
	const changes = all.filter(
		(change) => !PRIVATE_QUESTIONS.includes(change.questionId),
	);
	return {
		date: previous.date,
		changes,
		hasPrivateChange: changes.length < all.length,
	};
}

/**
 * The health forms of a patient, newest first, and what the latest completed
 * one warns about. A draft never counts for the warnings.
 *
 * Example: `getPatientHealth(repos, context, { patientId })` →
 * `{ forms: [...], warnings: { formId, formDate: "2027-03-01", alerts: ["Asma"], unanswered: [] } }`.
 */
export async function getPatientHealth(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<PatientHealth> {
	const { patientId } = patientHealthInput.parse(rawInput);
	const forms = await repos.healthForms.listOf(context.clinic.id, patientId);
	return {
		forms: forms.map((form) => summaryOf(form, forms, context)),
		warnings: latestWarnings(forms),
	};
}

function latestWarnings(forms: readonly HealthForm[]): HealthWarnings | null {
	const latest = latestCompleted(forms);
	if (!latest) return null;
	return { formId: latest.id, formDate: latest.date, ...warningsOf(latest) };
}

/** Only what the latest completed form warns about, for the screens of a visit. */
export async function healthWarningsOf(
	repos: Pick<Repositories, "healthForms">,
	context: ClinicContext,
	patientId: string,
): Promise<HealthWarnings | null> {
	return latestWarnings(await repos.healthForms.listOf(context.clinic.id, patientId));
}

function identityOf(patient: PatientRegistration): FormIdentity {
	const { name, birthDate, sex, cpf, address, addressNumber } = patient;
	const { district, city, zipCode, guardians } = patient;
	return {
		name,
		birthDate,
		sex,
		cpf,
		address,
		addressNumber,
		district,
		city,
		zipCode,
		guardians,
	};
}

async function registrationOf(
	repos: Pick<Repositories, "patients">,
	clinicId: string,
	patientId: string,
): Promise<PatientRegistration> {
	const patient = await repos.patients.findRegistration(clinicId, patientId);
	if (!patient) throw new DomainError("not_found", "Paciente não encontrado.");
	return patient;
}

export async function getHealthForm(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<HealthFormDetail> {
	const { id } = healthFormInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const form = await repos.healthForms.findById(clinicId, id);
	if (!form) throw new DomainError("not_found", NOT_FOUND);
	const [identity, previous] = await Promise.all([
		form.identity ?? registrationOf(repos, clinicId, form.patientId).then(identityOf),
		form.previousFormId
			? repos.healthForms.findById(clinicId, form.previousFormId)
			: null,
	]);
	const warnings = warningsOf(form);
	const { completedAt: _instant, ...shown } = form;
	return {
		...shown,
		identity,
		completion: completionOf(form, context),
		alerts: warnings.alerts,
		unansweredAlerts: warnings.unanswered,
		previous: previous && {
			date: previous.date,
			questionnaireVersion: previous.questionnaireVersion,
			answers: previous.answers,
		},
	};
}

/** "Não informado" tells nothing about who signs: it counts as missing. */
function knownRelationship(
	relationship: GuardianRelationship | "" | null | undefined,
): GuardianRelationship | null {
	return !relationship || relationship === "unknown" ? null : relationship;
}

/** Who most likely answers: whoever did the last time, or else the contact. */
function likelyRespondent(
	previous: HealthForm | undefined,
	patient: PatientRegistration,
): Respondent {
	if (previous) return previous.respondent;
	const contact = patient.guardians.find((guardian) => guardian.isContact);
	return {
		name: contact?.name ?? null,
		relationship: knownRelationship(contact?.relationship),
		rg: null,
		cpf: contact?.cpf ?? null,
	};
}

/**
 * Starts a form for the patient, dated today, with the answers of the latest
 * completed one to go through again. A patient has one draft at a time: with
 * one open, it is the one answered (so asking twice is harmless).
 *
 * Example: `startHealthForm(repos, context, { patientId })` → `{ id }`.
 */
export async function startHealthForm(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const { patientId } = patientHealthInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const patient = linkable(
			await tx.patients.findRegistration(clinicId, patientId),
			false,
			{
				missing: "Paciente não encontrado.",
				inactive: "Paciente inativo. Reative-o para preencher uma ficha.",
			},
		);
		const draft = await tx.healthForms.findDraft(clinicId, patientId);
		if (draft) return { id: draft.id };
		const previous = latestCompleted(await tx.healthForms.listOf(clinicId, patientId));
		const id = newId();
		await tx.healthForms.insertDraft(clinicId, {
			id,
			patientId,
			date: context.today,
			questionnaireVersion: CURRENT_QUESTIONNAIRE.version,
			// Read again on today's questionnaire: what it no longer asks is dropped.
			answers: carriedAnswers(CURRENT_QUESTIONNAIRE, previous?.answers ?? {}),
			reviewedSections: [],
			respondent: likelyRespondent(previous, patient),
			previousFormId: previous?.id ?? null,
			createdBy: context.userId,
		});
		return { id };
	});
}

/** The draft an edit is about, at the version the caller read. */
async function editableDraft(
	repos: Pick<Repositories, "healthForms">,
	clinicId: string,
	{ id, version }: { id: string; version: number },
): Promise<HealthForm> {
	const form = await repos.healthForms.findById(clinicId, id);
	if (!form) throw new DomainError("not_found", NOT_FOUND);
	if (form.status !== "draft") throw new DomainError("locked", LOCKED);
	assertSameVersion(form.version, version);
	return form;
}

/** A form is about what is known by now, never about a day to come. */
function assertFormDate(date: IsoDate, context: ClinicContext): void {
	assertRecordDate(date, context);
	if (date > context.today) {
		throw new DomainError("invalid", "A data da ficha não pode estar no futuro.");
	}
}

/**
 * Saves a draft as it is, however incomplete, and answers its new version.
 * Answers no longer asked are dropped (`cleanAnswers`).
 */
export async function saveHealthForm(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ version: number }> {
	const input = saveHealthFormInput.parse(rawInput);
	assertFormDate(input.date, context);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const form = await editableDraft(tx, clinicId, input);
		const questionnaire = questionnaireOf(form.questionnaireVersion);
		const tooLong = tooLongAnswer(questionnaire, input.answers, TEXT_LIMITS.answer);
		if (tooLong) {
			throw new DomainError(
				"invalid",
				`Resposta longa demais em “${tooLong}”: são no máximo ${TEXT_LIMITS.answer} caracteres.`,
			);
		}
		const answers = cleanAnswers(questionnaire, input.answers);
		const reviewed = questionnaire.sections
			.map((section) => section.id)
			.filter((id) => input.reviewedSections.includes(id));
		if (answers === null || reviewed.length !== new Set(input.reviewedSections).size) {
			throw new DomainError("invalid", "Resposta inválida.");
		}
		const saved = await tx.healthForms.updateDraft(
			clinicId,
			form.id,
			{
				date: input.date,
				answers,
				reviewedSections: reviewed,
				respondent: input.respondent,
			},
			form.version,
		);
		assertSaved(saved);
		return { version: form.version + 1 };
	});
}

/**
 * Completes a draft: every section gone through and who answered on record.
 * Questions may stay unanswered (the paper says so). From here on the form is
 * locked, with the patient's registration as it is now.
 */
export async function completeHealthForm(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const input = completeHealthFormInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const form = await editableDraft(tx, clinicId, input);
		const { sections } = questionnaireOf(form.questionnaireVersion);
		const missing = sections.filter(({ id }) => !form.reviewedSections.includes(id));
		if (missing.length > 0) {
			const titles = missing.map((section) => section.title).join(", ");
			throw new DomainError("invalid", `Falta conferir: ${titles}.`);
		}
		if (form.respondent.name === null || form.respondent.relationship === null) {
			throw new DomainError("invalid", "Informe quem respondeu e o parentesco.");
		}
		const patient = await registrationOf(tx, clinicId, form.patientId);
		if (patient.birthDate && form.date < patient.birthDate) {
			throw new DomainError(
				"invalid",
				`A data da ficha é anterior ao nascimento (${formatDate(patient.birthDate)}).`,
			);
		}
		const completion = {
			identity: identityOf(patient),
			completedBy: context.userId,
		};
		assertSaved(
			await tx.healthForms.complete(clinicId, form.id, completion, form.version),
		);
	});
}

/** Throws a draft away. A completed form is never deleted. */
export async function discardHealthForm(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = healthFormInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const form = await tx.healthForms.findById(clinicId, id);
		if (!form) throw new DomainError("not_found", NOT_FOUND);
		if (!(await tx.healthForms.deleteDraft(clinicId, id))) {
			throw new DomainError("invalid", "Ficha concluída não pode ser descartada.");
		}
	});
}

/** Marks the signed paper of a completed form as filed today, or takes that back. */
export async function archiveHealthForm(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, archived } = archiveHealthFormInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const form = await tx.healthForms.findById(clinicId, id);
		if (!form) throw new DomainError("not_found", NOT_FOUND);
		if (form.status !== "completed") {
			throw new DomainError(
				"invalid",
				`Conclua a ficha de ${formatDate(form.date)} antes de arquivar.`,
			);
		}
		assertSameVersion(form.version, version);
		const archivedOn = archived ? context.today : null;
		assertSaved(await tx.healthForms.setArchived(clinicId, id, archivedOn, version));
	});
}
