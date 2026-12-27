import type { IsoDate } from "../domain/dates.ts";

/**
 * What was done and decided in a visit. A note is of the patient, and may
 * belong to an appointment; a complement points to the note it adds to.
 */
export interface NewClinicalNote {
	id: string;
	patientId: string;
	/** The appointment it is about; null for a visit without one and for a complement. */
	appointmentId: string | null;
	/** The note this one complements. */
	complementsId: string | null;
	/** The day of the visit. With an appointment, the appointment's own date is what counts. */
	date: IsoDate;
	/** The clinic's day it was written on: from the next day on it is locked. */
	writtenOn: IsoDate;
	text: string;
	createdBy: string;
}

export interface ClinicalNoteRecord extends NewClinicalNote {
	/** Whoever last changed the text; null while it is as first written. */
	updatedBy: string | null;
	version: number;
}

export interface ClinicalNoteListItem extends ClinicalNoteRecord {
	/** Null when the account no longer exists. */
	authorName: string | null;
	/** The name of `updatedBy`. */
	editorName: string | null;
	appointment: { date: IsoDate; procedureName: string | null } | null;
}

export interface ClinicalNoteRepository {
	/** The patient's notes, complements included, in the order they were written. */
	listOf(clinicId: string, patientId: string): Promise<ClinicalNoteListItem[]>;
	findById(clinicId: string, noteId: string): Promise<ClinicalNoteRecord | null>;
	/** The note of an appointment; there is one at most. */
	findByAppointment(
		clinicId: string,
		appointmentId: string,
	): Promise<ClinicalNoteRecord | null>;
	/** Refused with a `DomainError` when the appointment already has a note. */
	insert(clinicId: string, note: NewClinicalNote): Promise<void>;
	/** False: nothing was written (the note is no longer at `expectedVersion`). */
	updateText(
		clinicId: string,
		noteId: string,
		change: { text: string; updatedBy: string },
		expectedVersion: number,
	): Promise<boolean>;
	/** Refused with a `DomainError` while a complement points to it. */
	delete(clinicId: string, noteId: string): Promise<void>;
}
