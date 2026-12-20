import { type IsoDate, isInMonth, type YearMonth } from "../dates.ts";
import { type FollowUp, followUpPanel } from "../follow-up.ts";
import type { Cents } from "../money.ts";
import type { MonthlySummary, SummaryReceipt } from "../summary.ts";
import { type SummaryTotals, sumSummaries } from "../summary.ts";
import { searchKey } from "../text.ts";
import { transferLine } from "../transfers.ts";
import type { SpreadsheetExpectation } from "./plan.ts";
import type { SheetPartnerReport, SheetSummaryRow } from "./summary-sheet.ts";

/*
 * Parity: what the system computes from the imported records against what the
 * workbook's own formulas computed. Every difference is listed with its cause;
 * one without a cause means the import or a rule is wrong.
 *
 * Known causes (docs/ai/importacao-2026.md):
 * - "rounding": the system rounds tax and commission to the cent on each
 *   receipt, the sheet never rounds. It is proven, not bounded: the same
 *   figure computed from the receipts' frozen terms *without* rounding has to
 *   equal the sheet's;
 * - "rows_without_amount": the sheet counts every dated row as an appointment,
 *   the import leaves out the rows without amount.
 *
 * Two things differ by design and are only noted, without an amount: material
 * of an entry without partner (it leaves the profit in both, but the sheet has
 * no transfer column for it) and overpayments (the sheet nets them into "em
 * aberto", the screens show them apart).
 *
 * Nothing here prints a total or a name: partners are called by the position
 * of their column on the summary sheet.
 */

export type ParityCause = "rounding" | "rows_without_amount";

export interface ParityLine {
	/** A month ("2026-03"), "total" (the year) or "retornos". */
	scope: string;
	column: string;
	/** System minus sheet: reais for money, units for counts. */
	difference: number;
	unit: "money" | "count";
	/** Null: nothing explains it. */
	cause: ParityCause | null;
}

/** Something that differs by design in a month; carries no amount. */
export interface ParityNote {
	month: YearMonth;
	kind: "material_without_partner" | "overpaid";
}

export interface ParityReport {
	/** How many figures were compared, equal ones included. */
	compared: number;
	/** Only the compared figures that differ. */
	differences: ParityLine[];
	notes: ParityNote[];
	/** What could not be compared, and why: the coverage is not complete. */
	notCompared: string[];
}

/** What the system holds for the year being compared. */
export interface SystemFigures {
	/** The twelve months, January first. */
	months: MonthlySummary[];
	partners: { id: string; name: string }[];
	/** The receipts of the year, with the terms frozen on each. */
	receipts: SummaryReceipt[];
	/** Rows of the appointments sheet the import left out, per month. */
	skippedRows: ReadonlyMap<YearMonth, number>;
	followUps: FollowUp[];
}

/** Float sums of the sheet are never exact; less than this is "equal", in cents. */
const NOISE_CENTS = 1e-6;

/** Tax and commissions of some receipts as the sheet computes them: not rounded. */
interface UnroundedCash {
	taxCents: number;
	commissionCents: Map<string | null, number>;
}

/**
 * The tax and the commission per partner of the receipts of `month` (null: all
 * of them), from the terms frozen on each receipt and without rounding.
 */
function unroundedCash(
	receipts: readonly SummaryReceipt[],
	month: YearMonth | null,
): UnroundedCash {
	const cash: UnroundedCash = { taxCents: 0, commissionCents: new Map() };
	for (const { date, amountCents, terms } of receipts) {
		if (month !== null && !isInMonth(date, month)) continue;
		if (terms.hasInvoice) cash.taxCents += (amountCents * terms.taxRateBps) / 10_000;
		const commission = (amountCents * terms.commissionRateBps) / 10_000;
		const before = cash.commissionCents.get(terms.partnerId) ?? 0;
		cash.commissionCents.set(terms.partnerId, before + commission);
	}
	return cash;
}

function commissionsOf(cash: UnroundedCash, partners: "with_partner" | "all"): number {
	let sum = 0;
	for (const [partnerId, cents] of cash.commissionCents) {
		if (partners === "all" || partnerId !== null) sum += cents;
	}
	return sum;
}

interface Comparing {
	report: ParityReport;
	scope: string;
}

/**
 * Compares one money figure. `unroundedCents` is the same figure computed
 * without rounding, for the columns the system rounds per receipt: a
 * difference is "rounding" only when that one equals the sheet's.
 */
function compareMoney(
	comparing: Comparing,
	column: string,
	systemCents: Cents,
	sheetReais: number,
	unroundedCents: number | null = null,
): void {
	comparing.report.compared += 1;
	const sheetCents = sheetReais * 100;
	const differenceCents = systemCents - sheetCents;
	if (Math.abs(differenceCents) <= NOISE_CENTS) return;
	const proven =
		unroundedCents !== null && Math.abs(unroundedCents - sheetCents) <= NOISE_CENTS;
	comparing.report.differences.push({
		scope: comparing.scope,
		column,
		difference: differenceCents / 100,
		unit: "money",
		cause: proven ? "rounding" : null,
	});
}

function compareCount(
	comparing: Comparing,
	column: string,
	system: number,
	sheet: number,
	explained: { amount: number; cause: ParityCause } | null = null,
): void {
	comparing.report.compared += 1;
	const difference = system - sheet;
	if (difference === 0) return;
	comparing.report.differences.push({
		scope: comparing.scope,
		column,
		difference,
		unit: "count",
		cause: explained && difference === explained.amount ? explained.cause : null,
	});
}

function partnerIdOf(system: SystemFigures, name: string): string | undefined {
	const wanted = searchKey(name);
	return system.partners.find((partner) => searchKey(partner.name) === wanted)?.id;
}

/** One row of the summary as the system has it, rounded and not. */
interface SystemRow {
	actual: SummaryTotals;
	cash: UnroundedCash;
	skippedRows: number;
}

/** The partner columns, called by their position: a name never reaches the report. */
function comparePartners(
	comparing: Comparing,
	system: SystemFigures,
	row: SystemRow,
	sheet: SheetSummaryRow,
): void {
	sheet.partners.forEach((column, index) => {
		// A partner the clinic does not have is owed nothing: compared against 0.
		const partnerId = partnerIdOf(system, column.name) ?? "";
		const line = transferLine(row.actual.partners, partnerId);
		const unrounded =
			line.materialCents + (row.cash.commissionCents.get(partnerId) ?? 0);
		const label = `repasse parceiro ${index + 1}`;
		compareMoney(comparing, label, line.transferCents, column.transfer, unrounded);
	});
}

function compareBilled(comparing: Comparing, row: SystemRow, sheet: SheetSummaryRow) {
	const { actual } = row;
	compareMoney(comparing, "faturamento", actual.revenueCents, sheet.revenue);
	compareMoney(comparing, "recebido", actual.receivedCents, sheet.received);
	compareMoney(comparing, "em aberto", actual.nettedOpenCents, sheet.open);
	compareMoney(comparing, "material", actual.materialCents, sheet.material);
	compareMoney(comparing, "custos fixos", actual.fixedCostsCents, sheet.fixedCosts);
	compareCount(comparing, "atendimentos", actual.entryCount, sheet.entryCount, {
		amount: -row.skippedRows,
		cause: "rows_without_amount",
	});
}

function compareCash(
	comparing: Comparing,
	system: SystemFigures,
	row: SystemRow,
	sheet: SheetSummaryRow,
): void {
	const { actual, cash } = row;
	const money = (column: string, cents: Cents, reais: number, unrounded: number) =>
		compareMoney(comparing, column, cents, reais, unrounded);
	const withoutPartner = transferLine(actual.partners, null);
	money("imposto", actual.taxCents, sheet.tax, cash.taxCents);
	comparePartners(comparing, system, row, sheet);
	// The sheet's total adds only its partner columns.
	const toPartners = actual.transferTotalCents - withoutPartner.transferCents;
	const partnersMaterial = actual.materialCents - withoutPartner.materialCents;
	const exactToPartners = commissionsOf(cash, "with_partner") + partnersMaterial;
	money("repasse total", toPartners, sheet.transferTotal, exactToPartners);
	const exactProfit =
		actual.receivedCents -
		cash.taxCents -
		commissionsOf(cash, "all") -
		actual.materialCents;
	const profit = actual.profitBeforeFixedCostsCents;
	money("lucro antes dos custos", profit, sheet.profitBeforeFixedCosts, exactProfit);
	const exactNet = exactProfit - actual.fixedCostsCents;
	money("lucro líquido", actual.netProfitCents, sheet.netProfit, exactNet);
}

function noteByDesign(report: ParityReport, month: MonthlySummary): void {
	const withoutPartner = transferLine(month.partners, null).materialCents;
	if (withoutPartner !== 0) {
		report.notes.push({ month: month.month, kind: "material_without_partner" });
	}
	if (month.overpaidCents !== 0) {
		report.notes.push({ month: month.month, kind: "overpaid" });
	}
}

function total(counts: ReadonlyMap<YearMonth, number>): number {
	let sum = 0;
	for (const count of counts.values()) sum += count;
	return sum;
}

function compareSummaryRow(
	comparing: Comparing,
	system: SystemFigures,
	row: SystemRow,
	sheet: SheetSummaryRow,
): void {
	compareBilled(comparing, row, sheet);
	compareCash(comparing, system, row, sheet);
}

function compareSummary(
	report: ParityReport,
	system: SystemFigures,
	expected: SpreadsheetExpectation,
): void {
	for (const sheetMonth of expected.summary.months) {
		const { month } = sheetMonth;
		const actual = system.months.find((each) => each.month === month);
		if (!actual) throw new Error(`No system summary for ${month}; expected 12 months`);
		const row: SystemRow = {
			actual,
			cash: unroundedCash(system.receipts, month),
			skippedRows: system.skippedRows.get(month) ?? 0,
		};
		compareSummaryRow({ report, scope: month }, system, row, sheetMonth);
		noteByDesign(report, actual);
	}
	const year: SystemRow = {
		actual: sumSummaries(system.months),
		cash: unroundedCash(system.receipts, null),
		skippedRows: total(system.skippedRows),
	};
	compareSummaryRow(
		{ report, scope: "total" },
		system,
		year,
		expected.summary.yearTotal,
	);
}

function compareFixedCosts(
	report: ParityReport,
	system: SystemFigures,
	expected: SpreadsheetExpectation,
): void {
	for (const { month, total: sheetTotal } of expected.fixedCostTotals) {
		const actual = system.months.find((each) => each.month === month);
		compareMoney(
			{ report, scope: month },
			"custos fixos (aba Custos Fixos)",
			actual?.fixedCostsCents ?? 0,
			sheetTotal,
		);
	}
}

function compareFollowUps(
	report: ParityReport,
	system: SystemFigures,
	expected: SpreadsheetExpectation,
): void {
	const comparing: Comparing = { report, scope: "retornos" };
	const sheet = expected.followUpPanel;
	// Status counts do not depend on the day; "atrasados" does, so it is only
	// compared on the day the sheet computed it.
	const day: IsoDate | null = expected.followUpsComputedOn;
	const actual = followUpPanel(system.followUps, day ?? "0000-01-01");
	compareCount(comparing, "não agendados", actual.unscheduled, sheet.unscheduled);
	compareCount(comparing, "agendados", actual.scheduled, sheet.scheduled);
	compareCount(comparing, "compareceram", actual.attended, sheet.attended);
	compareCount(comparing, "desistiram", actual.dropped, sheet.dropped);
	if (day !== null) {
		compareCount(comparing, "atrasados", actual.overdue, sheet.overdue);
		return;
	}
	report.notCompared.push(
		"retornos atrasados: a aba Retornos não mostra um único dia de cálculo (coluna de dias restantes)",
	);
}

const REPORT_LABEL = "relatório do parceiro selecionado";

function comparePartnerReport(
	report: ParityReport,
	system: SystemFigures,
	sheet: SheetPartnerReport,
): void {
	const month = system.months.find((each) => each.month === sheet.month);
	const partnerId = partnerIdOf(system, sheet.partner);
	if (!month || partnerId === undefined) {
		const missing = month ? "o parceiro não existe na clínica" : "o mês não é do ano";
		report.notCompared.push(`${REPORT_LABEL}: ${missing}`);
		return;
	}
	const line = transferLine(month.partners, partnerId);
	const cash = unroundedCash(system.receipts, sheet.month);
	const commission = cash.commissionCents.get(partnerId) ?? 0;
	const comparing: Comparing = { report, scope: sheet.month };
	const money = (what: string, cents: Cents, reais: number, unrounded: number | null) =>
		compareMoney(comparing, `${REPORT_LABEL}: ${what}`, cents, reais, unrounded);
	money("comissões", line.commissionCents, sheet.commission, commission);
	money("material", line.materialCents, sheet.material, null);
	money("total", line.transferCents, sheet.total, commission + line.materialCents);
}

/**
 * Compares the system's figures of the year with the workbook's: the monthly
 * summary column by column (partners included), the year total, the fixed
 * costs of each month, the follow-up panel and the partner report left
 * selected. What cannot be compared is listed in `notCompared`.
 *
 * Example: `compareWithSpreadsheet(expected, system).differences.filter((line) =>
 * line.cause === null)` → `[]` when everything is explained.
 */
export function compareWithSpreadsheet(
	expected: SpreadsheetExpectation,
	system: SystemFigures,
): ParityReport {
	const report: ParityReport = {
		compared: 0,
		differences: [],
		notes: [],
		notCompared: [],
	};
	compareSummary(report, system, expected);
	compareFixedCosts(report, system, expected);
	compareFollowUps(report, system, expected);
	const { partnerReport } = expected;
	if (partnerReport.kind === "read") {
		comparePartnerReport(report, system, partnerReport.report);
	} else {
		report.notCompared.push(`${REPORT_LABEL}: ${partnerReport.reason}`);
	}
	return report;
}

const CAUSE_TEXT: Record<ParityCause, string> = {
	rounding:
		"arredondamento por recebimento (sem arredondar, o sistema chega ao valor da planilha)",
	rows_without_amount:
		"linhas sem valor, que a planilha conta e a importação deixa de fora",
};

const NOTE_TEXT: Record<ParityNote["kind"], string> = {
	material_without_partner:
		'há material de lançamento sem parceiro: sai do lucro nos dois, mas só o sistema tem a linha "Sem parceiro" nos repasses',
	overpaid:
		"há valor pago a mais: a planilha desconta do em aberto, as telas mostram à parte",
};

/**
 * A by-design difference as text: where it exists, never how much.
 *
 * Example: `"2026-03: há valor pago a mais: a planilha desconta (...)"`.
 */
export function formatParityNote(note: ParityNote): string {
	return `${note.month}: ${NOTE_TEXT[note.kind]}`;
}

function signed(line: ParityLine): string {
	const sign = line.difference > 0 ? "+" : "-";
	const size = Math.abs(line.difference);
	if (line.unit === "count") return `${sign}${size}`;
	return `${sign}${size.toFixed(4).replace(".", ",")}`;
}

/**
 * One line of the parity report as text: only the difference, never a total.
 *
 * Example: `"2026-03, imposto: +0,0040 — arredondamento por recebimento (...)"`.
 */
export function formatParityLine(line: ParityLine): string {
	const cause = line.cause === null ? "SEM EXPLICAÇÃO" : CAUSE_TEXT[line.cause];
	return `${line.scope}, ${line.column}: ${signed(line)} — ${cause}`;
}
