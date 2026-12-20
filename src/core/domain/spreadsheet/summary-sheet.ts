import { monthOf, monthsOfYear, type YearMonth } from "../dates.ts";
import {
	CellProblem,
	cellAt,
	dateIn,
	expectHeaders,
	numberIn,
	type RowNote,
	readingRow,
	type SheetGrid,
	textIn,
} from "./grid.ts";

/*
 * What the spreadsheet itself computed: the "Resumo Mensal" sheet and the
 * selection left on "Relatório Parceiro". These are the results its formulas
 * cached in the file, in reais and not rounded; the parity check compares
 * them with what the system computes from the imported rows.
 */

export const SUMMARY_SHEET = "Resumo Mensal";
export const PARTNER_REPORT_SHEET = "Relatório Parceiro";

const HEADER_ROW = 3;
const HEADERS = {
	A: "Mês",
	B: "Faturamento",
	C: "Recebido",
	D: "Em Aberto",
	E: "Imposto",
	K: "Material Repassado",
	L: "Repasse Total",
	M: "Lucro antes dos Custos Fixos",
	N: "Custos Fixos",
	O: "Lucro Líquido",
	P: "Atendimentos",
};
/** One column per partner of the parameters sheet; an empty header is unused. */
const PARTNER_COLUMNS = ["F", "G", "H", "I", "J"];
const FIRST_MONTH_ROW = HEADER_ROW + 1;
const TOTAL_ROW = FIRST_MONTH_ROW + 12;

/** One row of the summary sheet, in reais as the formulas left them. */
export interface SheetSummaryRow {
	revenue: number;
	received: number;
	/** Billed minus received, overpayments subtracted (the sheet nets them). */
	open: number;
	tax: number;
	/** Commission plus material of each partner with a column. */
	partners: { name: string; transfer: number }[];
	material: number;
	/** Sum of the partner columns. */
	transferTotal: number;
	profitBeforeFixedCosts: number;
	fixedCosts: number;
	netProfit: number;
	/** Rows of the appointments sheet dated in the month, charged or not. */
	entryCount: number;
}

export interface SheetSummary {
	months: (SheetSummaryRow & { month: YearMonth })[];
	yearTotal: SheetSummaryRow;
}

function summaryRowAt(sheet: SheetGrid, row: number): SheetSummaryRow {
	const amount = (column: string): number => {
		const value = numberIn(cellAt(sheet, row, column));
		if (value === null) throw new CellProblem(`sem valor calculado em ${column}`);
		return value;
	};
	const partners = PARTNER_COLUMNS.flatMap((column) => {
		const name = textIn(cellAt(sheet, HEADER_ROW, column));
		return name === null ? [] : [{ name, transfer: amount(column) }];
	});
	return {
		revenue: amount("B"),
		received: amount("C"),
		open: amount("D"),
		tax: amount("E"),
		partners,
		material: amount("K"),
		transferTotal: amount("L"),
		profitBeforeFixedCosts: amount("M"),
		fixedCosts: amount("N"),
		netProfit: amount("O"),
		entryCount: amount("P"),
	};
}

function monthRowAt(
	sheet: SheetGrid,
	row: number,
	month: YearMonth,
	date1904: boolean,
): SheetSummaryRow & { month: YearMonth } {
	const firstDay = dateIn(cellAt(sheet, row, "A"), date1904);
	if (firstDay === null || monthOf(firstDay) !== month) {
		throw new CellProblem(`mês inesperado (esperado ${month})`);
	}
	return { month, ...summaryRowAt(sheet, row) };
}

/**
 * Reads the twelve months and the year total of the summary sheet; null (with
 * the reasons in `issues`) when a value is missing — a file saved by a program
 * that does not compute formulas has none.
 *
 * Example: `readSummarySheet(sheet, 2026, false, issues)?.months[5]?.revenue`.
 */
export function readSummarySheet(
	sheet: SheetGrid,
	year: number,
	date1904: boolean,
	issues: RowNote[],
): SheetSummary | null {
	const before = issues.length;
	readingRow(issues, sheet.name, HEADER_ROW, () =>
		expectHeaders(sheet, HEADER_ROW, HEADERS),
	);
	if (issues.length > before) return null;
	const months = monthsOfYear(year).flatMap((month, index) => {
		const row = FIRST_MONTH_ROW + index;
		const read = readingRow(issues, sheet.name, row, () =>
			monthRowAt(sheet, row, month, date1904),
		);
		return read ? [read] : [];
	});
	const yearTotal = readingRow(issues, sheet.name, TOTAL_ROW, () =>
		summaryRowAt(sheet, TOTAL_ROW),
	);
	return issues.length > before || !yearTotal ? null : { months, yearTotal };
}

/** The partner and month left selected on the partner report sheet, in reais. */
export interface SheetPartnerReport {
	month: YearMonth;
	partner: string;
	commission: number;
	material: number;
	total: number;
}

/** The partner report as read, or why it gives nothing to compare. */
export type PartnerReportReading =
	{ kind: "read"; report: SheetPartnerReport } | { kind: "unread"; reason: string };

const REPORT_LABELS = { month: 4, partner: 5, commission: 7, material: 8, total: 9 };

function partnerReportAt(sheet: SheetGrid, date1904: boolean): PartnerReportReading {
	const amount = (row: number) => numberIn(cellAt(sheet, row, "C"));
	const day = dateIn(cellAt(sheet, REPORT_LABELS.month, "C"), date1904);
	const partner = textIn(cellAt(sheet, REPORT_LABELS.partner, "C"));
	if (!day || !partner)
		return { kind: "unread", reason: "sem mês ou parceiro selecionado" };
	const commission = amount(REPORT_LABELS.commission);
	const material = amount(REPORT_LABELS.material);
	const total = amount(REPORT_LABELS.total);
	if (commission === null || material === null || total === null) {
		return { kind: "unread", reason: "sem totais calculados" };
	}
	const report = { month: monthOf(day), partner, commission, material, total };
	return { kind: "read", report };
}

/**
 * Reads the totals of the partner report as it was left. It is an optional
 * comparison, so a sheet that cannot be read does not refuse the workbook: the
 * reason comes back and the parity report says it was not compared.
 *
 * Example: `readPartnerReportSheet(sheet, false)` →
 * `{ kind: "read", report: { month, partner, commission, material, total } }`.
 */
export function readPartnerReportSheet(
	sheet: SheetGrid | null,
	date1904: boolean,
): PartnerReportReading {
	if (sheet === null) return { kind: "unread", reason: "a planilha não tem a aba" };
	try {
		return partnerReportAt(sheet, date1904);
	} catch (error) {
		if (!(error instanceof CellProblem)) throw error;
		return { kind: "unread", reason: "mês ou totais em formato inesperado" };
	}
}
