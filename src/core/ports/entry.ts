import type { IsoDate } from "../domain/dates.ts";
import type { Entry, EntryKind } from "../domain/entry.ts";
import type { Cents } from "../domain/money.ts";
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

/**
 * What an edit may change. The kind and the frozen tax rate are left out on
 * purpose: they never change after the entry is created.
 */
export type EntryChanges = Omit<NewEntry, "id" | "kind" | "taxRateBps">;

/** An entry with the names of what it points to and its total received so far. */
export interface EntryListItem extends EntryRecord {
	patientName: string | null;
	payerName: string | null;
	procedureName: string | null;
	partnerName: string | null;
	receivedCents: Cents;
}

export interface EntryFilter {
	/** Entry date within [from, to]; both or neither. */
	from?: IsoDate;
	to?: IsoDate;
	kind?: EntryKind;
	partnerId?: string;
	patientId?: string;
	payerId?: string;
	/** Only entries whose amount is greater than what was received. */
	withBalance?: boolean;
	/** By entry date. */
	order: "newest" | "oldest";
}

export interface EntryRepository {
	insert(clinicId: string, entry: NewEntry): Promise<void>;
	findById(clinicId: string, entryId: string): Promise<EntryRecord | null>;
	findListItem(clinicId: string, entryId: string): Promise<EntryListItem | null>;
	list(clinicId: string, filter: EntryFilter): Promise<EntryListItem[]>;
	update(clinicId: string, entryId: string, changes: EntryChanges): Promise<void>;
	delete(clinicId: string, entryId: string): Promise<void>;
	/** How many follow-ups point to the entry. */
	countFollowUps(clinicId: string, entryId: string): Promise<number>;
	/** Entries dated within [from, to], each with its total received so far. */
	listWithReceived(
		clinicId: string,
		from: IsoDate,
		to: IsoDate,
	): Promise<SummaryEntry[]>;
}
