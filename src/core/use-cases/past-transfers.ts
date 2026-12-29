import {
	addMonths,
	FIRST_MONTH,
	type IsoDate,
	monthOf,
	type YearMonth,
} from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import { pastTransfers } from "../domain/transfer-payment.ts";
import { partnerTransfers } from "../domain/transfers.ts";
import type { Clinic, Repositories } from "../ports/index.ts";
import { type PeriodRecords, readPeriodRecords } from "./period-records.ts";

/** The months the records are dated in, in order. */
function monthsOf(records: PeriodRecords): YearMonth[] {
	const dated = [...records.appointments, ...records.receipts];
	return [...new Set(dated.map(({ date }) => monthOf(date)))].sort();
}

/**
 * Brings one clinic to the control of paid transfers (phase 15.9): every
 * transfer already due on `today` is marked as paid on its due date, by the
 * total its month adds up to. It happens once per clinic, in one transaction
 * with the mark that says so (`arePastTransfersMarked`), not by looking for
 * payments: after it, a payment the clinic undid stays undone and a transfer
 * that falls due later stays to be paid.
 *
 * Example: `markPastTransfersPaid(repos, clinic, "2026-12-28")` → `{ marked: 14 }`;
 * the second time, `null`.
 */
export async function markPastTransfersPaid(
	repos: Pick<Repositories, "transaction">,
	clinic: Pick<Clinic, "id" | "transferDueDay">,
	today: IsoDate,
): Promise<{ marked: number } | null> {
	return repos.transaction(async (tx) => {
		if (await tx.clinics.arePastTransfersMarked(clinic.id)) return null;
		// A transfer due by today is of last month at the latest.
		const last = addMonths(monthOf(today), -1);
		const records = await readPeriodRecords(tx, clinic.id, [FIRST_MONTH, last]);
		const transfers = monthsOf(records).map((month) => ({
			month,
			partners: partnerTransfers({ month, ...records }),
		}));
		const past = pastTransfers(transfers, clinic.transferDueDay, today);
		for (const payment of past) {
			await tx.transferPayments.insert(clinic.id, { id: newId(), ...payment });
		}
		await tx.clinics.setPastTransfersMarked(clinic.id);
		return { marked: past.length };
	});
}
