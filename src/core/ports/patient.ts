import type { IsoDate } from "../domain/dates.ts";
import type { GuardianDetails } from "../domain/guardian.ts";

export type PatientSex = "female" | "male";

/** A patient as lists, pickers and records show it. */
export interface Patient {
	id: string;
	name: string;
	birthDate: IsoDate | null;
	/** Name of the guardian who is the contact: a copy kept by the use cases. */
	guardianName: string | null;
	/** WhatsApp number of the contact, digits only; a copy like the name. */
	guardianPhone: string | null;
	notes: string | null;
	active: boolean;
	/** Starts at 1 and grows by one on every edit. */
	version: number;
}

/** What only the patient's own page shows; never read for a list. */
export interface PatientPersonalData {
	sex: PatientSex | null;
	/** Digits only (`normalizeCpf`). */
	cpf: string | null;
	address: string | null;
	addressNumber: string | null;
	district: string | null;
	city: string | null;
	/** Digits only (`normalizeZipCode`). */
	zipCode: string | null;
}

/** The whole registration of a patient. */
export interface PatientRegistration extends Patient, PatientPersonalData {
	/** In the order of the form; exactly one is the contact, unless there are none. */
	guardians: GuardianDetails[];
}

/** What the repository stores: the patient plus its normalized name for search. */
export interface PatientRecord
	extends Omit<Patient, "version">,
		Partial<PatientPersonalData> {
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

/** What tells a patient from another of the same name (`patientHint`). */
export type PatientIdentity = Pick<Patient, "id" | "guardianName" | "birthDate">;

/** What still points to a patient. */
export interface PatientLinks {
	appointments: number;
	followUps: number;
	/** Health forms, drafts included. */
	healthForms: number;
	clinicalNotes: number;
	toothRecords: number;
}

export interface PatientRepository {
	/**
	 * Patients whose normalized name, or whose guardian's, contains the term,
	 * by normalized name and then id.
	 */
	search(clinicId: string, search: PatientSearch): Promise<Patient[]>;
	findById(clinicId: string, patientId: string): Promise<Patient | null>;
	/** The patient with the personal data and the guardians. */
	findRegistration(
		clinicId: string,
		patientId: string,
	): Promise<PatientRegistration | null>;
	/**
	 * Puts these guardians in place of the ones the patient had. The caller
	 * writes the patient in the same transaction (its `version` covers them).
	 */
	replaceGuardians(
		clinicId: string,
		patientId: string,
		guardians: readonly GuardianDetails[],
	): Promise<void>;
	/**
	 * Where a page of `search` starts after this patient: its stored normalized
	 * name and id; null when the clinic has no such patient.
	 */
	findPageAnchor(
		clinicId: string,
		patientId: string,
	): Promise<{ searchName: string; id: string } | null>;
	/** What tells each of these patients from another of the same name, in one query. */
	identitiesOf(
		clinicId: string,
		patientIds: readonly string[],
	): Promise<PatientIdentity[]>;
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
	/**
	 * Takes the guardians along. Refused with a `DomainError` while appointments,
	 * follow-ups, health forms, clinical notes or tooth records point to the patient.
	 */
	delete(clinicId: string, patientId: string): Promise<void>;
}
