import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import type {
	Repositories,
	StatementAppointment,
	StatementInvoice,
	StatementReceipt,
} from "../ports/index.ts";

/** The appointments, receipts and invoices dated within a run of months, as statements read them. */
export interface PeriodRecords {
	appointments: StatementAppointment[];
	receipts: StatementReceipt[];
	/** By issue date. */
	invoices: StatementInvoice[];
}

/**
 * Reads what the statements and the transfers of `months` (in order, without
 * gaps) are computed from: three lean queries, whatever the period holds. The
 * monthly summary, the yearly table and the partners' overview all read here,
 * so they always see the same records.
 *
 * Example: `readPeriodRecords(repos, clinicId, monthsOfYear(2027))`.
 */
export async function readPeriodRecords(
	repos: Pick<Repositories, "appointments" | "receipts" | "invoices">,
	clinicId: string,
	months: readonly [YearMonth, ...YearMonth[]],
): Promise<PeriodRecords> {
	const period = {
		from: firstDayOf(months[0]),
		to: lastDayOf(months[months.length - 1] as YearMonth),
	};
	const [appointments, receipts, invoices] = await Promise.all([
		repos.appointments.listForStatement(clinicId, period),
		repos.receipts.listForStatement(clinicId, period),
		repos.invoices.listForStatement(clinicId, period),
	]);
	return { appointments, receipts, invoices };
}
