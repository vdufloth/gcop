import type { IsoDate } from "../domain/dates.ts";
import type { FollowUpStatus } from "../domain/follow-up.ts";

export interface NewFollowUp {
	id: string;
	patientId: string;
	/** The appointment that originated the follow-up, when there is one. */
	entryId: string | null;
	/** When the patient should come back; null while nobody set a date. */
	dueDate: IsoDate | null;
	status: FollowUpStatus;
	notes: string | null;
}

/** A follow-up as stored. `version` starts at 1 and grows by one on every edit. */
export interface FollowUpRecord extends NewFollowUp {
	version: number;
}

/** What an edit may change; a follow-up never moves to another patient or entry. */
export type FollowUpChanges = Pick<NewFollowUp, "dueDate" | "status" | "notes">;

/** The appointment a follow-up came from, as far as the lists show it. */
export interface FollowUpOrigin {
	date: IsoDate;
	procedureName: string | null;
	notes: string | null;
}

export interface FollowUpListItem extends FollowUpRecord {
	patientName: string;
	guardianName: string | null;
	/** WhatsApp number of the guardian, digits only. */
	guardianPhone: string | null;
	origin: FollowUpOrigin | null;
}

export interface FollowUpFilter {
	/** Only follow-ups in one of these statuses. */
	statuses?: readonly FollowUpStatus[];
	patientId?: string;
	entryId?: string;
	/** Only follow-ups with a due date earlier than this one. */
	dueBefore?: IsoDate;
}

export interface FollowUpListing extends FollowUpFilter {
	/** At most this many follow-ups. */
	limit?: number;
	/** "created": newest first; "changed": the most recently edited first. */
	order: "created" | "changed";
}

export interface FollowUpRepository {
	/**
	 * Stores a new follow-up at version 1. An id already in use (by this clinic
	 * or any other) is refused with a `DomainError`.
	 */
	insert(clinicId: string, followUp: NewFollowUp): Promise<void>;
	findById(clinicId: string, followUpId: string): Promise<FollowUpRecord | null>;
	list(clinicId: string, listing: FollowUpListing): Promise<FollowUpListItem[]>;
	count(clinicId: string, filter: FollowUpFilter): Promise<number>;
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
	delete(clinicId: string, followUpId: string): Promise<void>;
}
