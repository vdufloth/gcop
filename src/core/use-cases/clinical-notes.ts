import { z } from "zod";
import { EARLIEST_RECORD_DATE, formatDate, type IsoDate } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import { TEXT_LIMITS } from "../domain/text.ts";
import type {
	ClinicalNoteListItem,
	ClinicalNoteRecord,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { type HealthWarnings, healthWarningsOf } from "./health-forms.ts";
import {
	assertSameVersion,
	assertSaved,
	clientId,
	isoDate,
	linkable,
	recordId,
	recordVersion,
} from "./shared.ts";

type WriteRepos = Pick<Repositories, "transaction">;

const NOT_FOUND = "Anotação não encontrada.";
const LOCKED =
	"Esta anotação só podia ser alterada no dia em que foi escrita. Acrescente um complemento.";

const noteText = z
	.string({ error: "Escreva a anotação." })
	.trim()
	.min(1, "Escreva a anotação.")
	.max(
		TEXT_LIMITS.clinicalNote,
		`A anotação deve ter no máximo ${TEXT_LIMITS.clinicalNote} caracteres.`,
	);

export const patientNotesInput = z.object({ patientId: recordId });
export const entryNoteInput = z.object({ entryId: recordId });
export const addNoteInput = z.discriminatedUnion("about", [
	/** The note of an appointment: its patient and date are the entry's. */
	z.object({
		about: z.literal("entry"),
		id: clientId,
		entryId: recordId,
		text: noteText,
	}),
	/** A visit without an entry (no charge, a phone call). */
	z.object({
		about: z.literal("visit"),
		id: clientId,
		patientId: recordId,
		date: isoDate,
		text: noteText,
	}),
	/** What came to light after the note was locked. */
	z.object({
		about: z.literal("note"),
		id: clientId,
		noteId: recordId,
		text: noteText,
	}),
]);
export const updateNoteInput = z.object({
	id: recordId,
	version: recordVersion,
	text: noteText,
});
export const deleteNoteInput = z.object({ id: recordId });

export type PatientNotesInput = z.input<typeof patientNotesInput>;
export type EntryNoteInput = z.input<typeof entryNoteInput>;
export type AddNoteInput = z.input<typeof addNoteInput>;
export type UpdateNoteInput = z.input<typeof updateNoteInput>;
export type DeleteNoteInput = z.input<typeof deleteNoteInput>;

/** The text of a note or of a complement, with who wrote it and when. */
export interface WrittenText {
	id: string;
	text: string;
	writtenOn: IsoDate;
	authorName: string | null;
	/** Someone else who changed it later that day; the name goes with the account. */
	editedBy: { name: string | null } | null;
	version: number;
	/** Still the day it was written: it can be changed or deleted. */
	editable: boolean;
}

export interface ClinicalNoteView extends WrittenText {
	/** The day of the visit. */
	date: IsoDate;
	entry: { id: string; procedureName: string | null } | null;
	/** Oldest first. */
	complements: WrittenText[];
}

function isEditable(note: Pick<ClinicalNoteRecord, "writtenOn">, today: IsoDate) {
	return note.writtenOn === today;
}

function writtenText(note: ClinicalNoteListItem, today: IsoDate): WrittenText {
	const { id, text, writtenOn, authorName, version, updatedBy } = note;
	const byAnother = updatedBy !== null && updatedBy !== note.createdBy;
	return {
		id,
		text,
		writtenOn,
		authorName,
		editedBy: byAnother ? { name: note.editorName } : null,
		version,
		editable: isEditable(note, today),
	};
}

async function notesOf(
	repos: Pick<Repositories, "clinicalNotes">,
	context: ClinicContext,
	patientId: string,
): Promise<ClinicalNoteView[]> {
	const { clinic, today } = context;
	const all = await repos.clinicalNotes.listOf(clinic.id, patientId);
	return all
		.filter((note) => note.complementsId === null)
		.map((note) => ({
			...writtenText(note, today),
			date: note.entry?.date ?? note.date,
			entry:
				note.entry && note.entryId
					? { id: note.entryId, procedureName: note.entry.procedureName }
					: null,
			complements: all
				.filter((other) => other.complementsId === note.id)
				.map((other) => writtenText(other, today)),
		}));
}

/** The patient's notes, each with its complements, in the order they were written. */
export async function listPatientNotes(
	repos: Pick<Repositories, "clinicalNotes">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<ClinicalNoteView[]> {
	const { patientId } = patientNotesInput.parse(rawInput);
	return notesOf(repos, context, patientId);
}

/** What whoever treats the patient sees on an appointment. */
export interface AppointmentRecord {
	note: ClinicalNoteView | null;
	warnings: HealthWarnings | null;
}

/**
 * The clinical side of an entry: its note and what the patient's health form
 * warns about. Null for a contract, which has no patient.
 *
 * Example: `getAppointmentRecord(repos, context, { entryId })`.
 */
export async function getAppointmentRecord(
	repos: Pick<Repositories, "clinicalNotes" | "entries" | "healthForms">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<AppointmentRecord | null> {
	const { entryId } = entryNoteInput.parse(rawInput);
	const entry = await repos.entries.findById(context.clinic.id, entryId);
	if (!entry) throw new DomainError("not_found", "Lançamento não encontrado.");
	if (entry.patientId === null) return null;
	const [notes, warnings] = await Promise.all([
		notesOf(repos, context, entry.patientId),
		healthWarningsOf(repos, context, entry.patientId),
	]);
	return { note: notes.find((note) => note.entry?.id === entryId) ?? null, warnings };
}

type NoteOrigin = Pick<
	ClinicalNoteRecord,
	"patientId" | "entryId" | "complementsId" | "date"
>;
type AddNote = z.output<typeof addNoteInput>;

async function appointmentOrigin(
	tx: Repositories,
	context: ClinicContext,
	entryId: string,
): Promise<NoteOrigin> {
	const entry = await tx.entries.findById(context.clinic.id, entryId);
	if (!entry?.patientId) {
		throw new DomainError("invalid", "Atendimento não encontrado.");
	}
	const { patientId, date } = entry;
	if (date > context.today) {
		throw new DomainError(
			"invalid",
			"Este atendimento ainda não aconteceu. Anote a partir do dia dele.",
		);
	}
	return { patientId, entryId, complementsId: null, date };
}

async function visitOrigin(
	tx: Repositories,
	context: ClinicContext,
	{ patientId, date }: { patientId: string; date: IsoDate },
): Promise<NoteOrigin> {
	if (date < EARLIEST_RECORD_DATE || date > context.today) {
		throw new DomainError(
			"invalid",
			`A data da visita deve ficar entre ${formatDate(EARLIEST_RECORD_DATE)} e hoje.`,
		);
	}
	linkable(await tx.patients.findById(context.clinic.id, patientId), false, {
		missing: "Paciente não encontrado.",
		inactive: "Paciente inativo. Reative-o para escrever uma anotação.",
	});
	return { patientId, entryId: null, complementsId: null, date };
}

async function complementOrigin(
	tx: Repositories,
	context: ClinicContext,
	noteId: string,
): Promise<NoteOrigin> {
	const note = await tx.clinicalNotes.findById(context.clinic.id, noteId);
	if (!note) throw new DomainError("not_found", NOT_FOUND);
	if (note.complementsId !== null) {
		throw new DomainError("invalid", "Um complemento é sempre da anotação original.");
	}
	if (isEditable(note, context.today)) {
		throw new DomainError("invalid", "A anotação é de hoje: edite o texto dela.");
	}
	const { patientId } = note;
	return { patientId, entryId: null, complementsId: note.id, date: context.today };
}

function originOf(
	tx: Repositories,
	context: ClinicContext,
	input: AddNote,
): Promise<NoteOrigin> {
	if (input.about === "entry") return appointmentOrigin(tx, context, input.entryId);
	if (input.about === "visit") return visitOrigin(tx, context, input);
	return complementOrigin(tx, context, input.noteId);
}

/** Whether a note already stored is about what this input is about. */
function isAbout(note: ClinicalNoteRecord, input: AddNote): boolean {
	if (input.about === "entry") return note.entryId === input.entryId;
	if (input.about === "note") return note.complementsId === input.noteId;
	const { patientId, date } = input;
	const isVisit = note.entryId === null && note.complementsId === null;
	return isVisit && note.patientId === patientId && note.date === date;
}

/**
 * The note was saved before, but its answer was lost and the form sent it
 * again: what was typed since then must reach the record, or be refused.
 */
async function repeatNote(
	tx: Repositories,
	context: ClinicContext,
	saved: ClinicalNoteRecord,
	input: AddNote,
): Promise<void> {
	const untouched = saved.version === 1 && saved.createdBy === context.userId;
	if (isAbout(saved, input)) {
		if (saved.text === input.text) return;
		if (untouched && isEditable(saved, context.today)) {
			const change = { text: input.text, updatedBy: context.userId };
			const { id, version } = saved;
			return assertSaved(
				await tx.clinicalNotes.updateText(context.clinic.id, id, change, version),
			);
		}
	}
	throw new DomainError(
		"conflict",
		"Esta anotação já foi salva com outro conteúdo. Copie o seu texto antes de recarregar.",
	);
}

/**
 * Writes a note about an appointment, about a visit without an entry, or as a
 * complement to a note already locked. An appointment has one note.
 * Idempotent on `id`; repeated with another text, the newer text is kept.
 *
 * Example: `addNote(repos, context, { about: "entry", entryId, text })` → `{ id }`.
 */
export async function addNote(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const input = addNoteInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const id = input.id ?? newId();
	await repos.transaction(async (tx) => {
		const saved = await tx.clinicalNotes.findById(clinicId, id);
		if (saved) return repeatNote(tx, context, saved, input);
		await tx.clinicalNotes.insert(clinicId, {
			id,
			...(await originOf(tx, context, input)),
			writtenOn: context.today,
			text: input.text,
			createdBy: context.userId,
		});
	});
	return { id };
}

/** A note that can still be changed: only on the day it was written. */
async function editableNote(
	tx: Repositories,
	context: ClinicContext,
	id: string,
): Promise<ClinicalNoteRecord> {
	const note = await tx.clinicalNotes.findById(context.clinic.id, id);
	if (!note) throw new DomainError("not_found", NOT_FOUND);
	if (!isEditable(note, context.today)) throw new DomainError("locked", LOCKED);
	return note;
}

/** Changes the text of a note or complement written today. */
export async function updateNote(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, text } = updateNoteInput.parse(rawInput);
	await repos.transaction(async (tx) => {
		const note = await editableNote(tx, context, id);
		assertSameVersion(note.version, version);
		assertSaved(
			await tx.clinicalNotes.updateText(
				context.clinic.id,
				id,
				{ text, updatedBy: context.userId },
				version,
			),
		);
	});
}

/** Deletes a note written today by mistake; from the next day on it stays. */
export async function deleteNote(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = deleteNoteInput.parse(rawInput);
	await repos.transaction(async (tx) => {
		await editableNote(tx, context, id);
		await tx.clinicalNotes.delete(context.clinic.id, id);
	});
}
