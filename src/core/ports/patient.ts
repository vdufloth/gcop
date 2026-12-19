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
}

/** What the repository stores: the patient plus its normalized name for search. */
export interface PatientRecord extends Patient {
	/** `searchKey(name)`: lowercase, without accents or punctuation. */
	searchName: string;
}

export interface PatientRepository {
	/**
	 * Patients whose normalized name contains `searchTerm` (already normalized
	 * with `searchKey`; empty lists everyone), by name, at most `limit`.
	 */
	search(clinicId: string, searchTerm: string, limit: number): Promise<Patient[]>;
	findById(clinicId: string, patientId: string): Promise<Patient | null>;
	/** Patients whose normalized name is exactly `searchName`. */
	findBySearchName(clinicId: string, searchName: string): Promise<Patient[]>;
	insert(clinicId: string, patient: PatientRecord): Promise<void>;
	update(
		clinicId: string,
		patientId: string,
		changes: Partial<Omit<PatientRecord, "id">>,
	): Promise<void>;
}
