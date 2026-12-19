import type { IsoDate } from "../domain/dates.ts";
import type { EntryKind } from "../domain/entry.ts";
import type { BasisPoints, Cents } from "../domain/money.ts";
import type { SummaryReceipt } from "../domain/summary.ts";

export interface NewReceipt {
	id: string;
	entryId: string;
	date: IsoDate;
	amountCents: Cents;
	paymentMethodId: string | null;
	notes: string | null;
}

/** What an edit may change; a receipt never moves to another entry. */
export type ReceiptChanges = Omit<NewReceipt, "id" | "entryId">;

/** The entry a receipt belongs to, as far as lists and breakdowns need it. */
export interface ReceiptEntry {
	kind: EntryKind;
	date: IsoDate;
	amountCents: Cents;
	patientName: string | null;
	payerName: string | null;
	procedureName: string | null;
	description: string | null;
	partnerId: string | null;
	partnerName: string | null;
	hasInvoice: boolean;
	taxRateBps: BasisPoints;
	commissionRateBps: BasisPoints;
}

export interface ReceiptListItem extends NewReceipt {
	paymentMethodName: string | null;
	entry: ReceiptEntry;
}

export interface ReceiptFilter {
	/** Receipt date within [from, to]; both or neither. */
	from?: IsoDate;
	to?: IsoDate;
	entryId?: string;
}

export interface ReceiptRepository {
	insert(clinicId: string, receipt: NewReceipt): Promise<void>;
	findById(clinicId: string, receiptId: string): Promise<NewReceipt | null>;
	/** Oldest first. */
	list(clinicId: string, filter: ReceiptFilter): Promise<ReceiptListItem[]>;
	update(clinicId: string, receiptId: string, changes: ReceiptChanges): Promise<void>;
	delete(clinicId: string, receiptId: string): Promise<void>;
	receivedFor(clinicId: string, entryId: string): Promise<Cents>;
	/** Receipts dated within [from, to], with the financial terms of their entry. */
	listWithEntry(
		clinicId: string,
		from: IsoDate,
		to: IsoDate,
	): Promise<SummaryReceipt[]>;
}
