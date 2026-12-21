import type { IsoDate } from "../domain/dates.ts";
import type { Entry, EntryKind } from "../domain/entry.ts";
import type { Cents } from "../domain/money.ts";

export interface NewEntry extends Entry {
	patientId: string | null;
	payerId: string | null;
	procedureId: string | null;
	description: string | null;
	durationMinutes: number | null;
	notes: string | null;
}

/** An entry as stored. `version` starts at 1 and grows by one on every edit. */
export interface EntryRecord extends NewEntry {
	version: number;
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
	/**
	 * Part of the patient's or payer's name, already normalized with
	 * `searchKey`; empty or absent matches everyone.
	 */
	nameTerm?: string;
	/** At most this many entries. */
	limit?: number;
	/** By entry date. */
	order: "newest" | "oldest";
}

/**
 * An entry as far as statements and transfers need it: amounts, partner,
 * procedure and the total received, without any name.
 */
export type StatementEntry = Pick<
	EntryRecord,
	"id" | "kind" | "date" | "partnerId" | "procedureId" | "amountCents" | "materialCents"
> & {
	/** Everything received for the entry so far, in any month. */
	receivedCents: Cents;
};

/** Count and sum of the balances of the entries that still have one. */
export interface OpenBalance {
	count: number;
	openCents: Cents;
}

/** The date of a patient's latest appointment. */
export interface LastAppointment {
	patientId: string;
	date: IsoDate;
}

export interface EntryRepository {
	/**
	 * Stores a new entry at version 1. An id already in use (by this clinic or
	 * any other) is refused with a `DomainError`.
	 */
	insert(clinicId: string, entry: NewEntry): Promise<void>;
	findById(clinicId: string, entryId: string): Promise<EntryRecord | null>;
	findListItem(clinicId: string, entryId: string): Promise<EntryListItem | null>;
	list(clinicId: string, filter: EntryFilter): Promise<EntryListItem[]>;
	/**
	 * The entries dated within [from, to] as statements read them: no name
	 * joins, and the total received summed only for those entries. Oldest first.
	 */
	listForStatement(
		clinicId: string,
		period: { from: IsoDate; to: IsoDate },
	): Promise<StatementEntry[]>;
	/**
	 * For each of the patients that has one, the date of the latest appointment
	 * dated up to `onOrBefore`; in one query, for a page of a list.
	 */
	lastAppointments(
		clinicId: string,
		patientIds: readonly string[],
		onOrBefore: IsoDate,
	): Promise<LastAppointment[]>;
	/** Totals of every entry with a balance, optionally narrowed by name. */
	openBalance(clinicId: string, nameTerm: string): Promise<OpenBalance>;
	/**
	 * Writes the changes only if the entry is still at `expectedVersion`, and
	 * moves it to the next one. False: nothing was written (someone else edited).
	 */
	update(
		clinicId: string,
		entryId: string,
		changes: EntryChanges,
		expectedVersion: number,
	): Promise<boolean>;
	delete(clinicId: string, entryId: string): Promise<void>;
}
