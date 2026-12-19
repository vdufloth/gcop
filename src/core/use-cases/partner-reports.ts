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
	partnerReport,
	partnersWithMovement,
	type ReportReceipt,
} from "../domain/partner-report.ts";
import type {
	EntryListItem,
	Partner,
	ReceiptListItem,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { currentMonth, optionalMonth, recordId } from "./shared.ts";

type Repos = Pick<Repositories, "partners" | "entries" | "receipts">;

const PARTNER_NOT_FOUND = "Parceiro não encontrado.";

export const getPartnerReportInput = z.object({
	month: optionalMonth,
	partnerId: recordId,
	/** Patients appear as initials ("P. T."); payers of contracts keep their name. */
	hidePatientNames: z.boolean({ error: "Opção inválida." }).default(false),
});
export const listPartnerTransfersInput = z.object({ month: optionalMonth }).default({});

export type GetPartnerReportInput = z.input<typeof getPartnerReportInput>;
export type ListPartnerTransfersInput = z.input<typeof listPartnerTransfersInput>;

/** Who and what a report line is about, as the partner reads it. */
interface LineSubject {
	/** The patient (or initials, when names are hidden) or the contract's payer. */
	billedTo: string;
	/** The procedure, or the description of a contract. */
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
	/** One per entry of the month with material, oldest first. */
	materials: MaterialRow[];
	/** Sum of what the commission lines received. */
	receivedTotalCents: Cents;
	commissionTotalCents: Cents;
	materialTotalCents: Cents;
	/** Commissions plus material: the partner's "repasse" of the monthly summary. */
	totalCents: Cents;
}

export interface PartnerTransferRow {
	partner: Pick<Partner, "id" | "name" | "active">;
	commissionCents: Cents;
	materialCents: Cents;
	totalCents: Cents;
}

/** Every partner's total of a month: the overview above the single reports. */
export interface PartnerTransfers {
	month: YearMonth;
	/** By name: active partners, plus inactive ones with something in the month. */
	partners: PartnerTransferRow[];
	totalCents: Cents;
}

interface MonthRecords {
	month: YearMonth;
	entries: EntryListItem[];
	receipts: ReceiptListItem[];
}

/** The same reads the monthly summary makes, so both always see the same records. */
async function monthRecords(
	repos: Repos,
	clinicId: string,
	month: YearMonth,
): Promise<MonthRecords> {
	const from = firstDayOf(month);
	const to = lastDayOf(month);
	const [entries, receipts] = await Promise.all([
		repos.entries.list(clinicId, { from, to, order: "oldest" }),
		repos.receipts.list(clinicId, { from, to }),
	]);
	return { month, entries, receipts };
}

function reportReceiptOf(receipt: ReceiptListItem): ReportReceipt {
	return {
		receiptId: receipt.id,
		date: receipt.date,
		amountCents: receipt.amountCents,
		entry: { id: receipt.entryId, date: receipt.entry.date },
		terms: receipt.terms,
	};
}

function reportOf(records: MonthRecords, partnerId: string) {
	return partnerReport({
		partnerId,
		month: records.month,
		receipts: records.receipts.map(reportReceiptOf),
		entries: records.entries,
	});
}

type Named = Pick<
	EntryListItem,
	"patientName" | "payerName" | "procedureName" | "description"
>;

function subjectOf(named: Named | undefined, hidePatientNames: boolean): LineSubject {
	if (!named) return { billedTo: "—", what: null };
	const patient =
		named.patientName !== null && hidePatientNames
			? nameInitials(named.patientName)
			: named.patientName;
	return {
		billedTo: patient ?? named.payerName ?? "—",
		what: named.procedureName ?? named.description,
	};
}

function sumOf<Line>(lines: Line[], cents: (line: Line) => Cents): Cents {
	return lines.reduce((total, line) => total + cents(line), 0);
}

/**
 * What one partner is owed for a month (default: the clinic's current month):
 * commission on each receipt of the month that was registered with this
 * partner, at the rate frozen on the receipt, plus the material of the
 * partner's entries dated in the month. The partner is looked up in the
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
	const receiptsById = new Map(records.receipts.map((item) => [item.id, item.entry]));
	const entriesById = new Map(records.entries.map((item) => [item.id, item]));
	return {
		commissions: report.commissions.map((line) => ({
			...line,
			...subjectOf(receiptsById.get(line.receiptId), hide),
		})),
		materials: report.materials.map((line) => ({
			...line,
			...subjectOf(entriesById.get(line.entryId), hide),
		})),
		receivedTotalCents: sumOf(report.commissions, (line) => line.receivedCents),
		commissionTotalCents: report.commissionTotalCents,
		materialTotalCents: report.materialTotalCents,
		totalCents: report.totalCents,
	};
}

/**
 * The total of every partner's report for a month (default: the clinic's
 * current month). Each row is that partner's `getPartnerReport` total, and
 * also the partner's "repasse" in the monthly summary.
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
		monthRecords(repos, clinicId, month),
	]);
	const moved = new Set(
		partnersWithMovement({
			month,
			receipts: records.receipts.map(reportReceiptOf),
			entries: records.entries,
		}),
	);
	const rows = partners
		.filter((partner) => partner.active || moved.has(partner.id))
		.map((partner) => transferRowOf(partner, records));
	return { month, partners: rows, totalCents: sumOf(rows, (row) => row.totalCents) };
}

function transferRowOf(partner: Partner, records: MonthRecords): PartnerTransferRow {
	const report = reportOf(records, partner.id);
	return {
		partner: { id: partner.id, name: partner.name, active: partner.active },
		commissionCents: report.commissionTotalCents,
		materialCents: report.materialTotalCents,
		totalCents: report.totalCents,
	};
}
