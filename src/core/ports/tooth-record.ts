import type { IsoDate } from "../domain/dates.ts";
import type { ToothMark } from "../domain/odontogram/marks.ts";

/** Something marked on a tooth. It is never edited: it is added to, or voided. */
export interface NewToothRecord extends Omit<ToothMark, "voidedOn"> {
	patientId: string;
	/** The filling that wrote or voided it, while it can still be undone. */
	openBatchId: string | null;
	createdBy: string;
}

export interface ToothRecord extends NewToothRecord {
	voidedOn: IsoDate | null;
	voidedBy: string | null;
}

export interface ToothRecordListItem extends ToothRecord {
	/** Null when the account no longer exists. */
	authorName: string | null;
	voidedByName: string | null;
}

export interface ToothVoiding {
	voidedOn: IsoDate;
	voidedBy: string;
	openBatchId: string | null;
}

export interface ToothRecordRepository {
	/** The patient's records, voided ones included, in the order they were made. */
	listOf(clinicId: string, patientId: string): Promise<ToothRecordListItem[]>;
	findById(clinicId: string, recordId: string): Promise<ToothRecord | null>;
	insert(clinicId: string, records: readonly NewToothRecord[]): Promise<void>;
	void(
		clinicId: string,
		recordIds: readonly string[],
		voiding: ToothVoiding,
	): Promise<void>;
	/** What was filled before can no longer be undone. */
	closeBatches(clinicId: string, patientId: string): Promise<void>;
	/** Takes back an open filling: removes what it wrote and restores what it voided. */
	undoBatch(clinicId: string, patientId: string, batchId: string): Promise<void>;
}
