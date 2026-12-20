import { compareNames, searchKey } from "../text.ts";
import {
	APPOINTMENT_NUMBER_CELLS,
	APPOINTMENTS_SHEET,
	type AppointmentSheet,
	readAppointmentSheet,
} from "./appointment-rows.ts";
import {
	FIXED_COST_NUMBER_CELLS,
	FIXED_COSTS_SHEET,
	FIXED_COSTS_TOTAL_LABEL,
	type FixedCostSheet,
	readFixedCostSheet,
} from "./fixed-cost-rows.ts";
import {
	computedDayOf,
	FOLLOW_UP_NUMBER_CELLS,
	FOLLOW_UPS_SHEET,
	type FollowUpRow,
	readFollowUpPanel,
	readFollowUpRows,
} from "./follow-up-rows.ts";
import {
	findSheet,
	type RowNote,
	type SheetGrid,
	type SpreadsheetGrids,
	warnTextCells,
} from "./grid.ts";
import {
	PARAMETERS_SHEET,
	readParameters,
	type SheetParameters,
} from "./parameters.ts";
import type {
	PlannedPerson,
	SpreadsheetExpectation,
	SpreadsheetImportOptions,
	SpreadsheetPlan,
	SpreadsheetPlanning,
} from "./plan.ts";
import { planEntries } from "./plan-entries.ts";
import { planFollowUps, planReceipts } from "./plan-links.ts";
import {
	RECEIPT_NUMBER_CELLS,
	RECEIPTS_SHEET,
	type ReceiptRow,
	readReceiptRows,
} from "./receipt-rows.ts";
import { similarNames } from "./similar-names.ts";
import {
	PARTNER_REPORT_SHEET,
	readPartnerReportSheet,
	readSummarySheet,
	SUMMARY_SHEET,
} from "./summary-sheet.ts";

/* The whole workbook → one plan, or the list of what refuses it. */

/** The sheet with that name; when missing, says so in `issues`. */
function sheetOrIssue(
	grids: SpreadsheetGrids,
	name: string,
	issues: RowNote[],
): SheetGrid | null {
	const sheet = findSheet(grids, name);
	if (!sheet) issues.push({ sheet: name, row: null, message: "aba não encontrada" });
	return sheet && { ...sheet, name };
}

/** The list of the parameters sheet plus the names the rows use, once each. */
function mergedNames(listed: readonly string[], used: Map<string, string>): string[] {
	const names = new Map(listed.map((name) => [searchKey(name), name]));
	for (const [key, name] of used) if (!names.has(key)) names.set(key, name);
	names.delete("");
	return [...names.values()];
}

function warnSimilarNames(
	patients: readonly PlannedPerson[],
	warnings: RowNote[],
): void {
	for (const [first, second] of similarNames(patients)) {
		warnings.push({
			sheet: second.sheet,
			row: second.row,
			message: `nome de paciente parecido com o de ${first.sheet}, linha ${first.row}: ficam como dois pacientes`,
		});
	}
}

function readExpectation(
	grids: SpreadsheetGrids,
	parameters: SheetParameters,
	rows: WorkbookRows,
	issues: RowNote[],
): SpreadsheetExpectation | null {
	const { date1904 } = grids;
	const summarySheet = sheetOrIssue(grids, SUMMARY_SHEET, issues);
	const summary =
		summarySheet && readSummarySheet(summarySheet, parameters.year, date1904, issues);
	const followUpsSheet = sheetOrIssue(grids, FOLLOW_UPS_SHEET, issues);
	const followUpPanel = followUpsSheet && readFollowUpPanel(followUpsSheet, issues);
	const reportSheet = findSheet(grids, PARTNER_REPORT_SHEET) ?? null;
	if (rows.fixedCosts.monthTotals.length === 0 && rows.fixedCosts.readable) {
		issues.push({
			sheet: FIXED_COSTS_SHEET,
			row: null,
			message: `linha "${FIXED_COSTS_TOTAL_LABEL}" não encontrada: sem os totais calculados não há como conferir os custos fixos`,
		});
	}
	if (!summary || !followUpPanel || issues.length > 0) return null;
	return {
		summary,
		fixedCostTotals: rows.fixedCosts.monthTotals,
		followUpPanel,
		followUpsComputedOn: computedDayOf(rows.followUps),
		partnerReport: readPartnerReportSheet(reportSheet, date1904),
	};
}

/** Contract procedures are not procedures of the clinic's list. */
function withoutContract(names: string[], options: SpreadsheetImportOptions): string[] {
	if (options.contractProcedure === null) return names;
	const contractKey = searchKey(options.contractProcedure);
	return names.filter((name) => searchKey(name) !== contractKey);
}

/** The rows of the four typed sheets, read but not yet linked. */
interface WorkbookRows {
	appointments: AppointmentSheet;
	receipts: ReceiptRow[];
	followUps: FollowUpRow[];
	fixedCosts: FixedCostSheet;
}

function readRows(
	grids: SpreadsheetGrids,
	year: number,
	issues: RowNote[],
): WorkbookRows {
	const { date1904 } = grids;
	const sheet = (name: string) => sheetOrIssue(grids, name, issues);
	const appointments = readAppointmentSheet(
		sheet(APPOINTMENTS_SHEET),
		date1904,
		issues,
	);
	const receiptsSheet = sheet(RECEIPTS_SHEET);
	const followUpsSheet = sheet(FOLLOW_UPS_SHEET);
	const costsSheet = sheet(FIXED_COSTS_SHEET);
	// Without a readable appointments sheet every link would be reported as broken.
	const linked = <Row>(
		from: SheetGrid | null,
		read: (from: SheetGrid) => Row[],
	): Row[] => (from && appointments.readable ? read(from) : []);
	return {
		appointments,
		receipts: linked(receiptsSheet, (from) => readReceiptRows(from, date1904, issues)),
		followUps: linked(followUpsSheet, (from) =>
			readFollowUpRows(from, date1904, issues),
		),
		fixedCosts: costsSheet
			? readFixedCostSheet(costsSheet, year, date1904, issues)
			: { costs: [], monthTotals: [], readable: false },
	};
}

/** Text where a date or an amount belongs, in every sheet a person types in. */
function warnTextInNumberCells(grids: SpreadsheetGrids, warnings: RowNote[]): void {
	const places = [
		[APPOINTMENTS_SHEET, APPOINTMENT_NUMBER_CELLS],
		[RECEIPTS_SHEET, RECEIPT_NUMBER_CELLS],
		[FOLLOW_UPS_SHEET, FOLLOW_UP_NUMBER_CELLS],
		[FIXED_COSTS_SHEET, FIXED_COST_NUMBER_CELLS],
	] as const;
	for (const [name, cells] of places) {
		const sheet = findSheet(grids, name);
		if (sheet) warnTextCells(sheet, cells, warnings);
	}
}

/** Without the labelled row of totals, the totals themselves may have been read as a cost. */
function warnWithoutTotals(fixedCosts: FixedCostSheet, warnings: RowNote[]): void {
	if (!fixedCosts.readable || fixedCosts.monthTotals.length > 0) return;
	warnings.push({
		sheet: FIXED_COSTS_SHEET,
		row: null,
		message: `linha "${FIXED_COSTS_TOTAL_LABEL}" não encontrada: confira se a linha de totais não foi importada como um custo`,
	});
}

function planWith(
	grids: SpreadsheetGrids,
	parameters: SheetParameters,
	options: SpreadsheetImportOptions,
	notes: { issues: RowNote[]; warnings: RowNote[] },
): SpreadsheetPlan {
	const rows = readRows(grids, parameters.year, notes.issues);
	const entries = planEntries(rows.appointments, parameters, options, notes);
	const receipts = planReceipts(rows.receipts, entries, options, notes);
	const followUps = planFollowUps(rows.followUps, entries, notes);
	const patients = [...entries.patients.values()];
	warnSimilarNames(patients, notes.warnings);
	warnTextInNumberCells(grids, notes.warnings);
	warnWithoutTotals(rows.fixedCosts, notes.warnings);
	const procedures = mergedNames(parameters.procedures, entries.procedures);
	const expectationIssues: RowNote[] = [];
	return {
		parameters,
		procedures: withoutContract(procedures, options),
		paymentMethods: mergedNames(parameters.paymentMethods, receipts.paymentMethods),
		patients,
		payers: [...entries.payers.values()],
		entries: entries.entries,
		receipts: receipts.receipts,
		followUps,
		fixedCosts: rows.fixedCosts.costs,
		skippedAppointments: entries.skipped,
		skippedReceipts: receipts.skipped,
		expectation: readExpectation(grids, parameters, rows, expectationIssues),
		expectationIssues,
	};
}

function byPlace(a: RowNote, b: RowNote): number {
	return compareNames(a.sheet ?? "", b.sheet ?? "") || (a.row ?? 0) - (b.row ?? 0);
}

/**
 * Reads the 2026 workbook and plans what an import writes. With any issue the
 * plan is null: an import is all or nothing. Notes are ordered by sheet and row
 * and never carry a name or an amount.
 *
 * Example: `planSpreadsheetImport(grids, { contractProcedure: "Contrato Exemplo",
 * skipWithoutAmount: false })` → `{ plan, issues: [], warnings }`.
 */
export function planSpreadsheetImport(
	grids: SpreadsheetGrids,
	options: SpreadsheetImportOptions,
): SpreadsheetPlanning {
	const notes = { issues: [] as RowNote[], warnings: [] as RowNote[] };
	const parametersSheet = sheetOrIssue(grids, PARAMETERS_SHEET, notes.issues);
	const parameters = parametersSheet && readParameters(parametersSheet, notes.issues);
	const plan = parameters ? planWith(grids, parameters, options, notes) : null;
	return {
		plan: notes.issues.length > 0 ? null : plan,
		issues: notes.issues.sort(byPlace),
		warnings: notes.warnings.sort(byPlace),
	};
}
