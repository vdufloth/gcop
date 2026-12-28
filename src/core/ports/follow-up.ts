import type { IsoDate } from "../domain/dates.ts";
import type { FollowUpStatus } from "../domain/follow-up.ts";

export interface NewFollowUp {
	id: string;
	patientId: string;
	/** The appointment that originated the follow-up, when there is one. */
	appointmentId: string | null;
	/** When the patient should come back; null while nobody set a date. */
	dueDate: IsoDate | null;
	status: FollowUpStatus;
	notes: string | null;
}

/** A follow-up as stored. `version` starts at 1 and grows by one on every edit. */
export interface FollowUpRecord extends NewFollowUp {
	/** The day it was closed; null while open or when nobody kept it. */
	closedOn: IsoDate | null;
	version: number;
}

/** What an edit may change; a follow-up never moves to another patient or appointment. */
export type FollowUpChanges = Pick<
	FollowUpRecord,
	"dueDate" | "status" | "closedOn" | "notes"
>;

/** The appointment a follow-up came from, as far as the lists show it. */
export interface FollowUpOrigin {
	date: IsoDate;
	procedureName: string | null;
	notes: string | null;
}

export interface FollowUpListItem extends FollowUpRecord {
	patientName: string;
	/** False: the patient was deactivated; no new follow-up can be planned for them. */
	patientActive: boolean;
	/** With the guardian's name, what tells homonyms apart (`patientHint`). */
	patientBirthDate: IsoDate | null;
	guardianName: string | null;
	/** WhatsApp number of the guardian, digits only. */
	guardianPhone: string | null;
	origin: FollowUpOrigin | null;
}

/** A closed follow-up's place in the "closed" order: the next page comes after it. */
export interface ClosedFollowUpPlace {
	closedOn: IsoDate | null;
	/** When it was last changed, in milliseconds. */
	changedAt: number;
	id: string;
}

export interface FollowUpFilter {
	/** Only follow-ups in one of these statuses. */
	statuses?: readonly FollowUpStatus[];
	patientId?: string;
	appointmentId?: string;
	/** Only follow-ups with a due date earlier than this one. */
	dueBefore?: IsoDate;
	/** Only follow-ups due within [from, to], both inclusive. */
	dueWithin?: { from: IsoDate; to: IsoDate };
	/**
	 * Part of the patient's name, already normalized with `searchKey`; empty or
	 * absent matches everyone.
	 */
	nameTerm?: string;
}

export interface FollowUpListing extends FollowUpFilter {
	/** At most this many follow-ups. */
	limit?: number;
	/** "created": newest first; "due": earliest due date first (ties: newest first). */
	order: "created" | "due";
}

export interface ClosedFollowUpListing extends Pick<FollowUpFilter, "nameTerm"> {
	/** The statuses that count as closed. */
	statuses: readonly FollowUpStatus[];
	limit: number;
	/** Only follow-ups after this place (keyset pagination). */
	after?: ClosedFollowUpPlace;
}

/** The earliest due date among a patient's open follow-ups. */
export interface NextFollowUp {
	patientId: string;
	/** Null when every open follow-up of the patient is still without a date. */
	dueDate: IsoDate | null;
}

export interface FollowUpRepository {
	/**
	 * Stores a new follow-up at version 1. An id already in use (by this clinic
	 * or any other) is refused with a `DomainError`.
	 */
	insert(clinicId: string, followUp: NewFollowUp): Promise<void>;
	findById(clinicId: string, followUpId: string): Promise<FollowUpRecord | null>;
	list(clinicId: string, listing: FollowUpListing): Promise<FollowUpListItem[]>;
	/**
	 * Closed follow-ups, the last closed first; then those without the day they
	 * were closed on, the last changed first. Each with its place in that order.
	 */
	listClosed(
		clinicId: string,
		listing: ClosedFollowUpListing,
	): Promise<{ followUp: FollowUpListItem; place: ClosedFollowUpPlace }[]>;
	count(clinicId: string, filter: FollowUpFilter): Promise<number>;
	/**
	 * For each of the patients with an open follow-up (`statuses`), the earliest
	 * due date among them; in one query, for a page of a list.
	 */
	nextDueOf(
		clinicId: string,
		patientIds: readonly string[],
		statuses: readonly FollowUpStatus[],
	): Promise<NextFollowUp[]>;
	/**
	 * Writes the changes only if the follow-up is still at `expectedVersion`, and
	 * moves it to the next one. False: nothing was written (someone else edited).
	 */
	update(
		clinicId: string,
		followUpId: string,
		changes: FollowUpChanges,
		expectedVersion: number,
	): Promise<boolean>;
	/**
	 * Moves every follow-up of the patient that is in one of `from` to `status`,
	 * closed on `closedOn`, each to its next version, and answers how many there were.
	 */
	closeOpenOf(
		clinicId: string,
		patientId: string,
		change: {
			from: readonly FollowUpStatus[];
			status: FollowUpStatus;
			closedOn: IsoDate;
		},
	): Promise<number>;
	delete(clinicId: string, followUpId: string): Promise<void>;
}
