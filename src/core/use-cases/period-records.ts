import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import type { Repositories, StatementEntry, StatementReceipt } from "../ports/index.ts";

/** The entries and receipts dated within a run of months, as statements read them. */
export interface PeriodRecords {
	entries: StatementEntry[];
	receipts: StatementReceipt[];
}

/**
 * Reads what the statements and the transfers of `months` (in order, without
 * gaps) are computed from: two lean queries, whatever the period holds. The
 * monthly summary, the yearly table and the partners' overview all read here,
 * so they always see the same records.
 *
 * Example: `readPeriodRecords(repos, clinicId, monthsOfYear(2027))`.
 */
export async function readPeriodRecords(
	repos: Pick<Repositories, "entries" | "receipts">,
	clinicId: string,
	months: readonly [YearMonth, ...YearMonth[]],
): Promise<PeriodRecords> {
	const period = {
		from: firstDayOf(months[0]),
		to: lastDayOf(months[months.length - 1] as YearMonth),
	};
	const [entries, receipts] = await Promise.all([
		repos.entries.listForStatement(clinicId, period),
		repos.receipts.listForStatement(clinicId, period),
	]);
	return { entries, receipts };
}
