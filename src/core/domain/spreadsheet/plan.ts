import type { IsoDate, YearMonth } from "../dates.ts";
import type { EntryKind } from "../entry.ts";
import type { FollowUpStatus } from "../follow-up.ts";
import type { BasisPoints, Cents } from "../money.ts";
import type { FixedCostRow } from "./fixed-cost-rows.ts";
import type { SheetFollowUpPanel } from "./follow-up-rows.ts";
import type { RowNote } from "./grid.ts";
import type { SheetParameters } from "./parameters.ts";
import type { PartnerReportReading, SheetSummary } from "./summary-sheet.ts";

/*
 * What an import of the 2026 workbook will write, already linked: every
 * receipt and follow-up knows which row of the appointments sheet it belongs
 * to. Names stay as text; the use case turns them into records of the clinic.
 */

export interface SpreadsheetImportOptions {
	/**
	 * The procedure that marks a row as a contract with a payer instead of an
	 * appointment of a patient. It is a fact of one clinic's workbook, so it
	 * always comes from whoever runs the import.
	 */
	contractProcedure: string | null;
	/**
	 * Rows without an amount (a visit that was not charged, a receipt line left
	 * empty) are left out instead of refusing the workbook. The patient of such
	 * a visit is still registered and its follow-ups stay with the patient.
	 */
	skipWithoutAmount: boolean;
}

/** A patient or a payer the workbook names, once per normalized name. */
export interface PlannedPerson {
	/** `searchKey` of the name: what makes two spellings one person. */
	key: string;
	name: string;
	/** Where the name first shows up. */
	sheet: string;
	row: number;
}

export interface PlannedEntry {
	/** Row of the appointments sheet. */
	row: number;
	kind: EntryKind;
	date: IsoDate;
	/** Key of the patient (appointment) or of the payer (contract). */
	personKey: string;
	/** Appointments only. */
	procedure: string | null;
	/** Contracts only: the procedure the sheet called it by. */
	description: string | null;
	partner: string | null;
	/** The partner's rate on the parameters sheet; 0 without a partner. */
	commissionRateBps: BasisPoints;
	amountCents: Cents;
	hasInvoice: boolean;
	materialCents: Cents;
	notes: string | null;
}

export interface PlannedReceipt {
	/** Row of the receipts sheet. */
	row: number;
	/** Row of the appointments sheet it pays. */
	entryRow: number;
	date: IsoDate;
	amountCents: Cents;
	paymentMethod: string | null;
	notes: string | null;
}

export interface PlannedFollowUp {
	/** Row of the follow-ups sheet. */
	row: number;
	patientKey: string;
	/** Row of the appointment it came from; null when it stays with the patient only. */
	entryRow: number | null;
	dueDate: IsoDate | null;
	status: FollowUpStatus;
}

/** A row of the appointments sheet left out for having no amount. */
export interface SkippedAppointment {
	row: number;
	month: YearMonth;
}

/** What the workbook's own formulas computed, for the parity check. */
export interface SpreadsheetExpectation {
	summary: SheetSummary;
	fixedCostTotals: { month: YearMonth; total: number }[];
	followUpPanel: SheetFollowUpPanel;
	/** The day the panel's "atrasados" was counted on; null when unknown. */
	followUpsComputedOn: IsoDate | null;
	partnerReport: PartnerReportReading;
}

export interface SpreadsheetPlan {
	parameters: SheetParameters;
	/** The parameters' lists plus whatever the rows use, once per name. */
	procedures: string[];
	paymentMethods: string[];
	patients: PlannedPerson[];
	payers: PlannedPerson[];
	entries: PlannedEntry[];
	receipts: PlannedReceipt[];
	followUps: PlannedFollowUp[];
	fixedCosts: FixedCostRow[];
	skippedAppointments: SkippedAppointment[];
	skippedReceipts: number;
	/** Null when the computed sheets could not be read (`expectationIssues`). */
	expectation: SpreadsheetExpectation | null;
	expectationIssues: RowNote[];
}

export interface SpreadsheetPlanning {
	/** Null when `issues` is not empty: nothing may be written. */
	plan: SpreadsheetPlan | null;
	/** What refuses the workbook, by sheet and row. */
	issues: RowNote[];
	/** What was decided for the person and deserves a look, by sheet and row. */
	warnings: RowNote[];
}
