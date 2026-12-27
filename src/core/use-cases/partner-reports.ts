import { z } from "zod";
import {
	firstDayOf,
	type IsoDate,
	lastDayOf,
	type YearMonth,
} from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";
import {
	type CommissionLine,
	type MaterialLine,
	nameInitials,
	type PartnerReport,
	partnerReport,
	type ReportReceipt,
} from "../domain/partner-report.ts";
import {
	partnerTransfers,
	type TransferRow,
	transferRows,
	transferTotal,
} from "../domain/transfers.ts";
import type {
	AppointmentListItem,
	Partner,
	ReceiptListItem,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { readPeriodRecords } from "./period-records.ts";
import { currentMonth, optionalMonth, recordId } from "./shared.ts";

type Repos = Pick<Repositories, "partners" | "appointments" | "receipts" | "invoices">;

const PARTNER_NOT_FOUND = "Parceiro não encontrado.";

export const getPartnerReportInput = z.object({
	month: optionalMonth,
	partnerId: recordId,
	/** Patients appear as initials ("P. T."); payers of other revenue keep their name. */
	hidePatientNames: z.boolean({ error: "Opção inválida." }).default(false),
});
export const listPartnerTransfersInput = z.object({ month: optionalMonth }).default({});

export type GetPartnerReportInput = z.input<typeof getPartnerReportInput>;
export type ListPartnerTransfersInput = z.input<typeof listPartnerTransfersInput>;

/** Who and what a report line is about, as the partner reads it. */
interface LineSubject {
	/** The patient (or initials, when names are hidden) or the payer of other revenue. */
	billedTo: string;
	/** The procedure, or the description of other revenue. */
	what: string | null;
}

export type CommissionRow = CommissionLine & LineSubject;
export type MaterialRow = MaterialLine & LineSubject;

/** What the clinic owes one partner for one month, ready to show and print. */
export interface PartnerReportView {
	month: YearMonth;
	partner: Pick<Partner, "id" | "name" | "active">;
	clinicName: string;
	/** Today in the clinic's time zone: the date printed on the report. */
	generatedOn: IsoDate;
	patientNamesHidden: boolean;
	/** One per receipt of the month frozen with this partner, oldest first. */
	commissions: CommissionRow[];
	/** One per appointment of the month with material, oldest first. */
	materials: MaterialRow[];
	/** Sum of what the commission lines received. */
	receivedTotalCents: Cents;
	commissionTotalCents: Cents;
	materialTotalCents: Cents;
	/** Commissions plus material: the partner's "repasse" of the monthly summary. */
	totalCents: Cents;
}

/** Every partner's total of a month: the overview above the single reports. */
export interface PartnerTransfers {
	month: YearMonth;
	/**
	 * By name (`transferRows`): partners with movement in the month or active,
	 * then the line without partner when it has an amount. The same rows, to the
	 * cent, as "Repasse por parceiro" of the month statement.
	 */
	rows: TransferRow[];
	commissionCents: Cents;
	materialCents: Cents;
	/** Sum of `rows`: the month's commissions plus material. */
	totalCents: Cents;
}

interface MonthRecords {
	month: YearMonth;
	appointments: AppointmentListItem[];
	receipts: ReceiptListItem[];
}

/** The month's appointments and receipts with the names a report line shows. */
async function monthRecords(
	repos: Repos,
	clinicId: string,
	month: YearMonth,
): Promise<MonthRecords> {
	const from = firstDayOf(month);
	const to = lastDayOf(month);
	const [appointments, receipts] = await Promise.all([
		repos.appointments.list(clinicId, { from, to, order: "oldest" }),
		repos.receipts.list(clinicId, { from, to }),
	]);
	return { month, appointments, receipts };
}

function reportReceiptOf(receipt: ReceiptListItem): ReportReceipt {
	const { source } = receipt;
	return {
		receiptId: receipt.id,
		date: receipt.date,
		amountCents: receipt.amountCents,
		appointment:
			source.of === "appointment"
				? { id: source.appointmentId, date: source.appointment.date }
				: null,
		terms: receipt.terms,
	};
}

function reportOf(records: MonthRecords, partnerId: string): PartnerReport {
	return partnerReport({
		partnerId,
		month: records.month,
		receipts: records.receipts.map(reportReceiptOf),
		appointments: records.appointments,
	});
}

type Named = Pick<AppointmentListItem, "patientName" | "procedureName">;

const UNKNOWN: LineSubject = { billedTo: "—", what: null };

function appointmentSubject(named: Named | undefined, hidePatientNames: boolean) {
	if (!named) return UNKNOWN;
	const { patientName, procedureName } = named;
	return {
		billedTo: hidePatientNames ? nameInitials(patientName) : patientName,
		what: procedureName,
	};
}

function receiptSubject(
	receipt: ReceiptListItem | undefined,
	hidePatientNames: boolean,
): LineSubject {
	if (!receipt) return UNKNOWN;
	const { source } = receipt;
	return source.of === "appointment"
		? appointmentSubject(source.appointment, hidePatientNames)
		: { billedTo: source.payerName, what: source.description };
}

function sumOf<Line>(lines: Line[], cents: (line: Line) => Cents): Cents {
	return lines.reduce((total, line) => total + cents(line), 0);
}

/**
 * What one partner is owed for a month (default: the clinic's current month):
 * commission on each receipt of the month that was registered with this
 * partner, at the rate frozen on the receipt, plus the material of the
 * partner's appointments dated in the month. The partner is looked up in the
 * clinic; an inactive one still has reports.
 *
 * Example: `getPartnerReport(repos, context, { month: "2027-03", partnerId })`
 * → `{ commissions: [...], materials: [...], totalCents: 45_000, ... }`.
 */
export async function getPartnerReport(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<PartnerReportView> {
	const input = getPartnerReportInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const partner = await repos.partners.findById(clinicId, input.partnerId);
	if (!partner) throw new DomainError("not_found", PARTNER_NOT_FOUND);
	const month = input.month ?? currentMonth(context);
	const records = await monthRecords(repos, clinicId, month);
	return {
		month,
		partner: { id: partner.id, name: partner.name, active: partner.active },
		clinicName: context.clinic.name,
		generatedOn: context.today,
		patientNamesHidden: input.hidePatientNames,
		...reportLines(records, partner.id, input.hidePatientNames),
	};
}

type ReportLines = Pick<
	PartnerReportView,
	| "commissions"
	| "materials"
	| "receivedTotalCents"
	| "commissionTotalCents"
	| "materialTotalCents"
	| "totalCents"
>;

/** The partner's lines of the month, each with who and what it is about. */
function reportLines(
	records: MonthRecords,
	partnerId: string,
	hide: boolean,
): ReportLines {
	const report = reportOf(records, partnerId);
	const receiptById = new Map(records.receipts.map((item) => [item.id, item]));
	const appointmentById = new Map(records.appointments.map((item) => [item.id, item]));
	return {
		commissions: report.commissions.map((line) => ({
			...line,
			...receiptSubject(receiptById.get(line.receiptId), hide),
		})),
		materials: report.materials.map((line) => ({
			...line,
			...appointmentSubject(appointmentById.get(line.appointmentId), hide),
		})),
		receivedTotalCents: sumOf(report.commissions, (line) => line.receivedCents),
		commissionTotalCents: report.commissionTotalCents,
		materialTotalCents: report.materialTotalCents,
		totalCents: report.totalCents,
	};
}

/**
 * What every partner is owed for a month (default: the clinic's current
 * month), from the same records and the same function as the monthly summary
 * (`partnerTransfers`): each row is that partner's "repasse" there and that
 * partner's `getPartnerReport` total, and the rows add up to the month's
 * commissions plus material.
 *
 * Example: `listPartnerTransfers(repos, context, { month: "2027-03" })`.
 */
export async function listPartnerTransfers(
	repos: Repos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<PartnerTransfers> {
	const month =
		listPartnerTransfersInput.parse(rawInput).month ?? currentMonth(context);
	const clinicId = context.clinic.id;
	const [partners, records] = await Promise.all([
		repos.partners.list(clinicId),
		readPeriodRecords(repos, clinicId, [month]),
	]);
	const rows = transferRows(partners, partnerTransfers({ month, ...records }));
	return {
		month,
		rows,
		commissionCents: sumOf(rows, (row) => row.commissionCents),
		materialCents: sumOf(rows, (row) => row.materialCents),
		totalCents: transferTotal(rows),
	};
}
