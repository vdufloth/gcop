import { monthOf, monthsOfYear, type YearMonth } from "../dates.ts";
import type { Cents } from "../money.ts";
import { searchKey } from "../text.ts";
import {
	CellProblem,
	cellAt,
	centsIn,
	dateIn,
	expectHeaders,
	hasTypedCells,
	numberIn,
	type RowNote,
	readingRow,
	type SheetGrid,
	textIn,
	typedCell,
} from "./grid.ts";

/*
 * The "Custos Fixos" sheet: one row per cost, a standard monthly amount and
 * one column per month. A month cell holds the formula "= standard amount"
 * until someone types over it; only typed cells are amounts of that month.
 */

export const FIXED_COSTS_SHEET = "Custos Fixos";
const HEADER_ROW = 4;
const HEADERS = { A: "Descrição", B: "Categoria", C: "Valor Padrão" };
/** January to December. */
const MONTH_COLUMNS = ["D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O"];
const TYPED_COLUMNS = ["A", "B", "C", ...MONTH_COLUMNS];
/** Every amount: text there gets a warning (`warnTextCells`). */
export const FIXED_COST_NUMBER_CELLS = {
	headerRow: HEADER_ROW,
	columns: ["C", ...MONTH_COLUMNS],
};
/** The label of the row of monthly totals; the rows of costs end above it. */
export const FIXED_COSTS_TOTAL_LABEL = "TOTAL DO MÊS";

export interface FixedCostMonthAmount {
	month: YearMonth;
	amountCents: Cents;
}

export interface FixedCostRow {
	row: number;
	description: string;
	category: string | null;
	defaultCents: Cents | null;
	/** Only the months someone typed an amount for. */
	typedMonths: FixedCostMonthAmount[];
}

export interface FixedCostSheet {
	costs: FixedCostRow[];
	/** The sheet's own total of each month, in reais, as its formulas left it. */
	monthTotals: { month: YearMonth; total: number }[];
	/** False when the header is not the expected one and nothing was read. */
	readable: boolean;
}

function nonNegative(cents: Cents | null): Cents | null {
	if (cents !== null && cents < 0) throw new CellProblem("valor negativo");
	return cents;
}

function fixedCostAt(sheet: SheetGrid, row: number, months: YearMonth[]): FixedCostRow {
	const typed = (column: string) => typedCell(cellAt(sheet, row, column));
	const description = textIn(typed("A"));
	if (description === null) throw new CellProblem("valor sem descrição do custo");
	const typedMonths: FixedCostMonthAmount[] = [];
	MONTH_COLUMNS.forEach((column, index) => {
		const amountCents = nonNegative(centsIn(typed(column)));
		if (amountCents === null) return;
		typedMonths.push({ month: months[index] as YearMonth, amountCents });
	});
	return {
		row,
		description,
		category: textIn(typed("B")),
		defaultCents: nonNegative(centsIn(typed("C"))),
		typedMonths,
	};
}

/** The month columns must be January to December of the workbook's year. */
function assertMonthColumns(
	sheet: SheetGrid,
	months: YearMonth[],
	date1904: boolean,
): void {
	MONTH_COLUMNS.forEach((column, index) => {
		const firstDay = dateIn(cellAt(sheet, HEADER_ROW, column), date1904);
		if (firstDay !== null && monthOf(firstDay) === months[index]) return;
		throw new CellProblem(
			`cabeçalho inesperado na coluna ${column} (esperado o mês ${months[index]})`,
		);
	});
}

/**
 * The row of totals has the exact label and a formula in every month. A cost
 * someone happened to call "Total ..." is typed, so it stays a cost.
 */
function isTotalRow(sheet: SheetGrid, row: number): boolean {
	const label = searchKey(textIn(cellAt(sheet, row, "A")) ?? "");
	if (label !== searchKey(FIXED_COSTS_TOTAL_LABEL)) return false;
	return MONTH_COLUMNS.every((column) => cellAt(sheet, row, column).formula);
}

/** A row typed under the totals is not in them: importing it would break the sheet's own sum. */
function belowTotals(totalRow: number): never {
	throw new CellProblem(
		`linha preenchida abaixo da linha de totais (linha ${totalRow}): mova o custo para cima dela ou apague a linha`,
	);
}

function monthTotalsAt(
	sheet: SheetGrid,
	row: number,
	months: YearMonth[],
): FixedCostSheet["monthTotals"] {
	return MONTH_COLUMNS.map((column, index) => {
		const total = numberIn(cellAt(sheet, row, column));
		if (total === null) throw new CellProblem(`total do mês sem valor em ${column}`);
		return { month: months[index] as YearMonth, total };
	});
}

/**
 * Reads the fixed costs of `year` and the sheet's monthly totals. Rows that
 * cannot be read go to `issues`.
 *
 * Example: `readFixedCostSheet(sheet, 2026, false, issues).costs`.
 */
export function readFixedCostSheet(
	sheet: SheetGrid,
	year: number,
	date1904: boolean,
	issues: RowNote[],
): FixedCostSheet {
	const months = monthsOfYear(year);
	const read: FixedCostSheet = { costs: [], monthTotals: [], readable: false };
	const headersFit = readingRow(issues, sheet.name, HEADER_ROW, () => {
		expectHeaders(sheet, HEADER_ROW, HEADERS);
		assertMonthColumns(sheet, months, date1904);
		return true;
	});
	if (!headersFit) return read;
	read.readable = true;
	let totalRow: number | null = null;
	for (let row = HEADER_ROW + 1; row <= sheet.rows.length; row++) {
		if (totalRow === null && isTotalRow(sheet, row)) {
			totalRow = row;
			read.monthTotals =
				readingRow(issues, sheet.name, row, () => monthTotalsAt(sheet, row, months)) ??
				[];
			continue;
		}
		if (!hasTypedCells(sheet, row, TYPED_COLUMNS)) continue;
		const cost = readingRow(issues, sheet.name, row, () =>
			totalRow === null ? fixedCostAt(sheet, row, months) : belowTotals(totalRow),
		);
		if (cost) read.costs.push(cost);
	}
	return read;
}
