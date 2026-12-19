import type { IsoDate } from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";
import type { SummaryReceipt } from "../domain/summary.ts";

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
