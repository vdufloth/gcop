import type { IsoDate } from "../domain/dates.ts";
import type { Entry, EntryKind } from "../domain/entry.ts";
import type { SummaryEntry } from "../domain/summary.ts";

export interface NewEntry extends Entry {
	patientId: string | null;
	payerId: string | null;
	procedureId: string | null;
	description: string | null;
	durationMinutes: number | null;
	notes: string | null;
}

export interface EntryRecord extends NewEntry {
	kind: EntryKind;
}

export interface EntryRepository {
	insert(clinicId: string, entry: NewEntry): Promise<void>;
	findById(clinicId: string, entryId: string): Promise<EntryRecord | null>;
	/** Entries dated within [from, to], each with its total received so far. */
	listWithReceived(
		clinicId: string,
		from: IsoDate,
		to: IsoDate,
	): Promise<SummaryEntry[]>;
}
