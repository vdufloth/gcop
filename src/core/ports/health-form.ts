import type { IsoDate } from "../domain/dates.ts";
import type { GuardianDetails, GuardianRelationship } from "../domain/guardian.ts";
import type { Answers } from "../domain/health-form/answers.ts";
import type { PatientPersonalData } from "./patient.ts";

export type HealthFormStatus = "draft" | "completed";

/** The registration printed on a form: the patient's and the guardians'. */
export interface FormIdentity extends PatientPersonalData {
	name: string;
	birthDate: IsoDate | null;
	guardians: GuardianDetails[];
}

/** Who answered the questions and signs the paper. */
export interface Respondent {
	name: string | null;
	relationship: GuardianRelationship | null;
	/** As typed: its format changes from state to state. */
	rg: string | null;
	/** Digits only (`normalizeCpf`). */
	cpf: string | null;
}

export interface HealthForm {
	id: string;
	patientId: string;
	date: IsoDate;
	status: HealthFormStatus;
	questionnaireVersion: number;
	answers: Answers;
	/** Ids of the sections the person went through. */
	reviewedSections: string[];
	/** Frozen on completion; null while a draft. */
	identity: FormIdentity | null;
	respondent: Respondent;
	/** The completed form this one started from. */
	previousFormId: string | null;
	/** The instant it was completed; null while a draft. */
	completedAt: Date | null;
	/** When the signed paper was filed. */
	archivedOn: IsoDate | null;
	version: number;
}

export interface NewHealthForm
	extends Omit<
		HealthForm,
		"status" | "identity" | "completedAt" | "archivedOn" | "version"
	> {
	createdBy: string;
}

export type HealthFormChanges = Partial<
	Pick<HealthForm, "date" | "answers" | "reviewedSections" | "respondent">
>;

export interface HealthFormRepository {
	/** The patient's forms, the newest date first (same date: the latest made). */
	listOf(clinicId: string, patientId: string): Promise<HealthForm[]>;
	findById(clinicId: string, formId: string): Promise<HealthForm | null>;
	findDraft(clinicId: string, patientId: string): Promise<HealthForm | null>;
	/** Refused by the database when the patient already has a draft. */
	insertDraft(clinicId: string, form: NewHealthForm): Promise<void>;
	/**
	 * Writes to a draft still at `expectedVersion` and moves it to the next one.
	 * False: nothing was written (edited elsewhere, or no longer a draft).
	 */
	updateDraft(
		clinicId: string,
		formId: string,
		changes: HealthFormChanges,
		expectedVersion: number,
	): Promise<boolean>;
	/** Locks a draft with the registration of the moment. False as in `updateDraft`. */
	complete(
		clinicId: string,
		formId: string,
		completion: { identity: FormIdentity; completedBy: string },
		expectedVersion: number,
	): Promise<boolean>;
	/** Deletes a draft; a completed form is never deleted. False: it was not a draft. */
	deleteDraft(clinicId: string, formId: string): Promise<boolean>;
	/** Says when the signed paper of a completed form was filed; null takes it back. */
	setArchived(
		clinicId: string,
		formId: string,
		archivedOn: IsoDate | null,
		expectedVersion: number,
	): Promise<boolean>;
}
