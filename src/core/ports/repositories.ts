import type { IsoDate } from "../domain/dates.ts";
import type { Entry, EntryKind } from "../domain/entry.ts";
import type { FixedCost } from "../domain/fixed-cost.ts";
import type { BasisPoints, Cents } from "../domain/money.ts";
import type { SummaryEntry, SummaryReceipt } from "../domain/summary.ts";

/**
 * Persistence contracts. Every method takes the clinic id first: there is no
 * way to read or write business data without naming the clinic.
 */

export type Role = "owner" | "admin";

export interface Clinic {
	id: string;
	slug: string;
	name: string;
	timeZone: string;
	taxRateBps: BasisPoints;
	followUpAlertDays: number;
}

export interface ClinicRepository {
	findBySlug(slug: string): Promise<Clinic | null>;
	findById(clinicId: string): Promise<Clinic | null>;
	roleOf(clinicId: string, userId: string): Promise<Role | null>;
}

export interface PartnerRepository {
	findById(
		clinicId: string,
		partnerId: string,
	): Promise<{ id: string; commissionRateBps: BasisPoints; active: boolean } | null>;
}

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

export interface NewReceipt {
	id: string;
	entryId: string;
	date: IsoDate;
	amountCents: Cents;
	paymentMethodId: string | null;
	notes: string | null;
}

export interface ReceiptRepository {
	insert(clinicId: string, receipt: NewReceipt): Promise<void>;
	receivedFor(clinicId: string, entryId: string): Promise<Cents>;
	/** Receipts dated within [from, to], with the financial terms of their entry. */
	listWithEntry(
		clinicId: string,
		from: IsoDate,
		to: IsoDate,
	): Promise<SummaryReceipt[]>;
}

export interface FixedCostRepository {
	list(clinicId: string): Promise<FixedCost[]>;
}

export interface Repositories {
	clinics: ClinicRepository;
	partners: PartnerRepository;
	entries: EntryRepository;
	receipts: ReceiptRepository;
	fixedCosts: FixedCostRepository;
}
