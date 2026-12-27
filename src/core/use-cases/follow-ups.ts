import { z } from "zod";
import { addDays, type IsoDate } from "../domain/dates.ts";
import {
	DONE_FOLLOW_UP_STATUSES,
	daysRemaining,
	FOLLOW_UP_STATUSES,
	type FollowUpStatus,
	type FollowUpUrgency,
	groupByUrgency,
	OPEN_FOLLOW_UP_STATUSES,
	urgency,
} from "../domain/follow-up.ts";
import { newId } from "../domain/id.ts";
import { patientHint } from "../domain/patient.ts";
import { whatsAppUrl } from "../domain/whatsapp.ts";
import type {
	FollowUpChanges,
	FollowUpListItem,
	NewFollowUp,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertRecordDate,
	assertSameVersion,
	assertSaved,
	clientId,
	isoDate,
	linkable,
	notesText,
	optionalId,
	recordId,
	recordVersion,
} from "./shared.ts";

type ReadRepos = Pick<Repositories, "followUps">;
type WriteRepos = Pick<Repositories, "transaction">;
type LinkRepos = Pick<Repositories, "patients" | "appointments">;

const NOT_FOUND = "Retorno não encontrado.";
const PATIENT_NOT_FOUND = "Paciente não encontrado.";
const APPOINTMENT_NOT_FOUND = "Atendimento não encontrado.";
const PATIENT = {
	missing: PATIENT_NOT_FOUND,
	inactive: "Este paciente está inativo. Reative o cadastro para agendar um retorno.",
};

/** How many closed follow-ups the screen lists (the newest ones). */
export const DONE_FOLLOW_UPS_SHOWN = 100;
/** How many overdue and how many upcoming follow-ups the home screen lists. */
export const FOLLOW_UP_ALERTS_SHOWN = 5;

/** "" and null both mean "no date yet". */
const optionalDueDate = z
	.string({ error: "Data inválida." })
	.nullish()
	.transform((value) => value || null)
	.pipe(isoDate.nullable());

const INVALID_STATUS = "Situação inválida.";

export const createFollowUpInput = z.object({
	id: clientId,
	/** Either the patient or the appointment the follow-up comes from. */
	patientId: optionalId,
	appointmentId: optionalId,
	/**
	 * The name of `appointmentId` up to phase 13d. A page opened before that
	 * deploy still sends it: ignored, the follow-up would lose its appointment.
	 */
	entryId: z.never({ error: "O app foi atualizado. Recarregue a página." }).optional(),
	dueDate: optionalDueDate,
	/** A new follow-up is open: "unscheduled" unless the visit is already booked. */
	status: z
		.enum(OPEN_FOLLOW_UP_STATUSES, { error: INVALID_STATUS })
		.default("unscheduled"),
	notes: notesText,
});
export const updateFollowUpInput = z.object({
	id: recordId,
	version: recordVersion,
	dueDate: optionalDueDate,
	status: z.enum(FOLLOW_UP_STATUSES, { error: INVALID_STATUS }),
	notes: notesText,
});
export const followUpIdInput = z.object({ id: recordId });
export const patientFollowUpsInput = z.object({ patientId: recordId });
export const appointmentFollowUpsInput = z.object({ appointmentId: recordId });

export type CreateFollowUpInput = z.input<typeof createFollowUpInput>;
export type UpdateFollowUpInput = z.input<typeof updateFollowUpInput>;
export type FollowUpIdInput = z.input<typeof followUpIdInput>;
export type PatientFollowUpsInput = z.input<typeof patientFollowUpsInput>;
export type AppointmentFollowUpsInput = z.input<typeof appointmentFollowUpsInput>;

/** A follow-up as the screens show it, with what today makes of it. */
export interface FollowUpView extends FollowUpListItem {
	urgency: FollowUpUrgency;
	/** Days until the due date; negative when overdue, null when closed or undated. */
	daysRemaining: number | null;
	/** Opens a chat with the guardian; null without a phone that can be a mobile. */
	whatsAppUrl: string | null;
	/** Guardian or birth date, to tell patients of the same name apart; null with neither. */
	patientHint: string | null;
}

/** How many follow-ups each tab of the screen holds. */
export interface FollowUpCounts {
	overdue: number;
	upcoming: number;
	undated: number;
	later: number;
	done: number;
}

export interface FollowUpBoard {
	today: IsoDate;
	/** The clinic's alert window: "upcoming" is due within this many days. */
	alertDays: number;
	counts: FollowUpCounts;
	/** Most overdue first. */
	overdue: FollowUpView[];
	/** Soonest first. */
	upcoming: FollowUpView[];
	/** Newest first. */
	undated: FollowUpView[];
	/** Soonest first. */
	later: FollowUpView[];
	/** The latest `DONE_FOLLOW_UPS_SHOWN` closed ones, last changed first. */
	done: FollowUpView[];
}

/** What the home screen shows: the counts and the first few of each list. */
export interface FollowUpAlerts {
	overdueCount: number;
	upcomingCount: number;
	overdue: FollowUpView[];
	upcoming: FollowUpView[];
}

/**
 * Turns stored follow-ups into what the screens show, seen from the clinic's
 * today.
 *
 * Example: `found.map(followUpViewer(context))`.
 */
export function followUpViewer(
	context: ClinicContext,
): (followUp: FollowUpListItem) => FollowUpView {
	const { today, clinic } = context;
	return (followUp) => ({
		...followUp,
		urgency: urgency(followUp, today, clinic.followUpAlertDays),
		daysRemaining: daysRemaining(followUp, today),
		whatsAppUrl: whatsAppUrl(followUp.guardianPhone),
		patientHint: patientHint({
			guardianName: followUp.guardianName,
			birthDate: followUp.patientBirthDate,
		}),
	});
}

const viewer = followUpViewer;

async function openGroups(repos: ReadRepos, context: ClinicContext) {
	const open = await repos.followUps.list(context.clinic.id, {
		statuses: OPEN_FOLLOW_UP_STATUSES,
		order: "created",
	});
	return groupByUrgency(
		open.map(viewer(context)),
		context.today,
		context.clinic.followUpAlertDays,
	);
}

/**
 * Every open follow-up of the clinic split into the tabs of the follow-up
 * screen (overdue, upcoming, undated, later), the latest closed ones, and the
 * count of each tab.
 *
 * Example: `(await listFollowUps(repos, context)).counts.overdue` → `3`.
 */
export async function listFollowUps(
	repos: ReadRepos,
	context: ClinicContext,
): Promise<FollowUpBoard> {
	const closed = { statuses: DONE_FOLLOW_UP_STATUSES };
	const [groups, done, doneCount] = await Promise.all([
		openGroups(repos, context),
		repos.followUps.list(context.clinic.id, {
			...closed,
			order: "changed",
			limit: DONE_FOLLOW_UPS_SHOWN,
		}),
		repos.followUps.count(context.clinic.id, closed),
	]);
	return {
		today: context.today,
		alertDays: context.clinic.followUpAlertDays,
		counts: {
			overdue: groups.overdue.length,
			upcoming: groups.upcoming.length,
			undated: groups.undated.length,
			later: groups.later.length,
			done: doneCount,
		},
		...groups,
		done: done.map(viewer(context)),
	};
}

/**
 * Overdue and upcoming follow-ups for the home screen: how many there are and
 * the first `FOLLOW_UP_ALERTS_SHOWN` of each (most overdue, then soonest). The
 * database counts and cuts: the home screen never loads every open follow-up.
 * Same rules as `urgency`: overdue is due before today; upcoming is due from
 * today to today plus the clinic's alert window.
 */
export async function followUpAlerts(
	repos: ReadRepos,
	context: ClinicContext,
): Promise<FollowUpAlerts> {
	const clinicId = context.clinic.id;
	const { today } = context;
	const open = { statuses: OPEN_FOLLOW_UP_STATUSES };
	const overdue = { ...open, dueBefore: today };
	const upcoming = {
		...open,
		dueWithin: { from: today, to: addDays(today, context.clinic.followUpAlertDays) },
	};
	const first = { order: "due", limit: FOLLOW_UP_ALERTS_SHOWN } as const;
	const [overdueCount, upcomingCount, overdueFirst, upcomingFirst] = await Promise.all([
		repos.followUps.count(clinicId, overdue),
		repos.followUps.count(clinicId, upcoming),
		repos.followUps.list(clinicId, { ...overdue, ...first }),
		repos.followUps.list(clinicId, { ...upcoming, ...first }),
	]);
	return {
		overdueCount,
		upcomingCount,
		overdue: overdueFirst.map(viewer(context)),
		upcoming: upcomingFirst.map(viewer(context)),
	};
}

/**
 * How many follow-ups are overdue today: open and due before today. The same
 * rule as `urgency(...) === "overdue"`, asked of the database for the menu badge.
 */
export async function countOverdueFollowUps(
	repos: ReadRepos,
	context: ClinicContext,
): Promise<number> {
	return repos.followUps.count(context.clinic.id, {
		statuses: OPEN_FOLLOW_UP_STATUSES,
		dueBefore: context.today,
	});
}

/** Every follow-up of one patient, newest first. */
export async function listPatientFollowUps(
	repos: ReadRepos & Pick<Repositories, "patients">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<FollowUpView[]> {
	const { patientId } = patientFollowUpsInput.parse(rawInput);
	const patient = await repos.patients.findById(context.clinic.id, patientId);
	if (!patient) throw new DomainError("not_found", PATIENT_NOT_FOUND);
	const found = await repos.followUps.list(context.clinic.id, {
		patientId,
		order: "created",
	});
	return found.map(viewer(context));
}

/** The follow-ups that came from one appointment, newest first. */
export async function listAppointmentFollowUps(
	repos: ReadRepos & Pick<Repositories, "appointments">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<FollowUpView[]> {
	const { appointmentId } = appointmentFollowUpsInput.parse(rawInput);
	const appointment = await repos.appointments.findById(
		context.clinic.id,
		appointmentId,
	);
	if (!appointment) throw new DomainError("not_found", APPOINTMENT_NOT_FOUND);
	const found = await repos.followUps.list(context.clinic.id, {
		appointmentId,
		order: "created",
	});
	return found.map(viewer(context));
}

/** "Agendado" says a visit is booked, so it needs the day it is booked for. */
function assertSchedulable(status: FollowUpStatus, dueDate: IsoDate | null): void {
	if (status === "scheduled" && dueDate === null) {
		throw new DomainError(
			"invalid",
			"Informe a data para marcar o retorno como agendado.",
		);
	}
}

/**
 * The patient a new follow-up is for: the one of the origin appointment when there
 * is one (which must be an appointment), else the one sent. Both are looked up
 * within the clinic.
 */
async function patientIdFor(
	repos: LinkRepos,
	clinicId: string,
	input: { patientId: string | null; appointmentId: string | null },
): Promise<string> {
	if (input.appointmentId === null) {
		if (input.patientId === null)
			throw new DomainError("invalid", "Escolha o paciente.");
		return input.patientId;
	}
	const appointment = await repos.appointments.findById(clinicId, input.appointmentId);
	if (!appointment) throw new DomainError("invalid", APPOINTMENT_NOT_FOUND);
	if (input.patientId !== null && input.patientId !== appointment.patientId) {
		throw new DomainError("invalid", "O atendimento é de outro paciente.");
	}
	return appointment.patientId;
}

/**
 * Plans the return of a patient, from an appointment (`appointmentId`) or directly
 * (`patientId`). The patient must be active. Without a due date the follow-up
 * shows up under "Sem data".
 *
 * Idempotent on `id`: a repeat with an id this clinic already has answers that
 * follow-up and writes nothing. An id that belongs to another clinic is refused.
 *
 * Example: `createFollowUp(repos, context, { appointmentId, dueDate: "2027-09-10" })`
 * → `{ id }`.
 */
export async function createFollowUp(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const { id: sentId, entryId: _, ...input } = createFollowUpInput.parse(rawInput);
	if (input.dueDate !== null) assertRecordDate(input.dueDate, context);
	assertSchedulable(input.status, input.dueDate);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const repeated = sentId ? await tx.followUps.findById(clinicId, sentId) : null;
		if (repeated) return { id: repeated.id };
		const patientId = await patientIdFor(tx, clinicId, input);
		linkable(await tx.patients.findById(clinicId, patientId), false, PATIENT);
		const followUp: NewFollowUp = { ...input, id: sentId ?? newId(), patientId };
		await tx.followUps.insert(clinicId, followUp);
		return { id: followUp.id };
	});
}

/**
 * Changes the due date, the status or the notes of a follow-up; the patient
 * and the origin appointment never change. `version` must be the one the caller
 * loaded.
 *
 * Example: `updateFollowUp(repos, context, { id, version: 1, dueDate:
 * "2027-09-10", status: "attended", notes: null })`.
 */
export async function updateFollowUp(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, ...sent } = updateFollowUpInput.parse(rawInput);
	const changes: FollowUpChanges = sent;
	assertSchedulable(changes.status, changes.dueDate);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const followUp = await tx.followUps.findById(clinicId, id);
		if (!followUp) throw new DomainError("not_found", NOT_FOUND);
		assertSameVersion(followUp.version, version);
		// A date that stays as it was is not checked again: it was valid when set.
		if (changes.dueDate !== null && changes.dueDate !== followUp.dueDate) {
			assertRecordDate(changes.dueDate, context);
		}
		assertSaved(await tx.followUps.update(clinicId, id, changes, version));
	});
}

/** Removes a follow-up; nothing else points to it. */
export async function deleteFollowUp(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = followUpIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const followUp = await tx.followUps.findById(clinicId, id);
		if (!followUp) throw new DomainError("not_found", NOT_FOUND);
		await tx.followUps.delete(clinicId, id);
	});
}
