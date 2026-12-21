import type { IsoDate } from "../domain/dates.ts";

export interface Patient {
	id: string;
	name: string;
	birthDate: IsoDate | null;
	guardianName: string | null;
	/** WhatsApp number of the guardian, digits only. */
	guardianPhone: string | null;
	notes: string | null;
	active: boolean;
	/** Starts at 1 and grows by one on every edit. */
	version: number;
}

/** What the repository stores: the patient plus its normalized name for search. */
export interface PatientRecord extends Omit<Patient, "version"> {
	/** `searchKey(name)`: lowercase, without accents or punctuation. */
	searchName: string;
	/** `searchKey(guardianName)`; null without a guardian. */
	guardianSearchName: string | null;
}

export interface PatientSearch {
	/**
	 * Part of the patient's or the guardian's name, already normalized with
	 * `searchKey`; empty lists everyone.
	 */
	searchTerm: string;
	/** Inactive patients are left out unless this is set. */
	includeInactive: boolean;
	limit: number;
	/**
	 * Only patients after this one in the list order (normalized name, then id):
	 * the next page of a list (keyset pagination).
	 */
	after?: { searchName: string; id: string };
}

/** What still points to a patient. */
export interface PatientLinks {
	entries: number;
	followUps: number;
}

export interface PatientRepository {
	/**
	 * Patients whose normalized name, or whose guardian's, contains the term,
	 * by normalized name and then id.
	 */
	search(clinicId: string, search: PatientSearch): Promise<Patient[]>;
	findById(clinicId: string, patientId: string): Promise<Patient | null>;
	/**
	 * Where a page of `search` starts after this patient: its stored normalized
	 * name and id; null when the clinic has no such patient.
	 */
	findPageAnchor(
		clinicId: string,
		patientId: string,
	): Promise<{ searchName: string; id: string } | null>;
	/** Patients whose normalized name is exactly `searchName`. */
	findBySearchName(clinicId: string, searchName: string): Promise<Patient[]>;
	insert(clinicId: string, patient: PatientRecord): Promise<void>;
	/**
	 * Writes the changes only if the patient is still at `expectedVersion`, and
	 * moves it to the next one. False: nothing was written (someone else edited).
	 */
	update(
		clinicId: string,
		patientId: string,
		changes: Partial<Omit<PatientRecord, "id">>,
		expectedVersion: number,
	): Promise<boolean>;
	countLinks(clinicId: string, patientId: string): Promise<PatientLinks>;
	/** Refused with a `DomainError` while entries or follow-ups point to the patient. */
	delete(clinicId: string, patientId: string): Promise<void>;
}
