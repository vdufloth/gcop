import { type IsoDate, isIsoDate } from "../dates.ts";
import { type BasisPoints, type Cents, parseBRL } from "../money.ts";
import { searchKey } from "../text.ts";

/*
 * A workbook as plain rows: what the 2026 spreadsheet import reads. The file
 * format stays outside `core` (`infra/xlsx` turns an .xlsx into these grids);
 * everything here is pure and works on invented grids in tests.
 */

export type GridValue = string | number | boolean | null;

/** One cell: what it shows and whether a formula computed it. */
export interface GridCell {
	/** The typed value or, for a formula, the result the file has cached. */
	value: GridValue;
	formula: boolean;
}

/** The header row and the last row of an Excel table, 1-based. */
export interface GridTable {
	headerRow: number;
	lastRow: number;
}

export interface SheetGrid {
	name: string;
	/** `rows[0]` is row 1; `rows[r][0]` is column A. Rows may be ragged. */
	rows: GridCell[][];
	/** The sheet's table, when it has one: rows below it (totals) are not rows of data. */
	table: GridTable | null;
}

export interface SpreadsheetGrids {
	/** Whether date serials count from 1904 (old Mac workbooks) instead of 1900. */
	date1904: boolean;
	sheets: SheetGrid[];
}

/** The cell that is missing a value a row cannot go without. */
export function required<Value>(value: Value | null, message: string): Value {
	if (value === null) throw new CellProblem(message);
	return value;
}

/**
 * Something the import has to say about one row. Never carries what the row
 * holds (no name, no amount): the sheet and the row number are enough to find it.
 */
export interface RowNote {
	/** Null: about the workbook or the clinic as a whole. */
	sheet: string | null;
	row: number | null;
	message: string;
	/** Why, for the notes a caller reacts to. */
	code?: "without_amount" | "existing_entries";
}

/** A cell that cannot be read as what the column expects. */
export class CellProblem extends Error {
	constructor(message: string) {
		super(message);
		this.name = "CellProblem";
	}
}

const EMPTY_CELL: GridCell = { value: null, formula: false };

/**
 * Column letter to 0-based index.
 *
 * Example: `columnIndex("A")` → `0`; `columnIndex("AB")` → `27`.
 */
export function columnIndex(letters: string): number {
	if (!/^[A-Z]+$/.test(letters)) {
		throw new RangeError(
			`Column must be letters such as "A" or "AB", got "${letters}"`,
		);
	}
	let index = 0;
	for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
	return index - 1;
}

/**
 * The cell at a 1-based row and a column letter; an empty cell when the sheet
 * does not reach it.
 *
 * Example: `cellAt(sheet, 4, "B")`.
 */
export function cellAt(sheet: SheetGrid, row: number, column: string): GridCell {
	return sheet.rows[row - 1]?.[columnIndex(column)] ?? EMPTY_CELL;
}

/** Nothing to read: empty, or a text of spaces (a formula answering ""). */
export function isBlank(cell: GridCell): boolean {
	return (
		cell.value === null || (typeof cell.value === "string" && cell.value.trim() === "")
	);
}

/** What a person typed: a formula cell counts as empty. */
export function typedCell(cell: GridCell): GridCell {
	return cell.formula ? EMPTY_CELL : cell;
}

/** The sheet with that name, accents and case ignored. */
export function findSheet(grids: SpreadsheetGrids, name: string): SheetGrid | null {
	const wanted = searchKey(name);
	return grids.sheets.find((sheet) => searchKey(sheet.name) === wanted) ?? null;
}

/**
 * The row numbers that may hold data below a header row: down to the end of
 * the sheet's table or, without one, of the sheet.
 *
 * Example: `dataRows(sheet, 3)` → `[4, 5, ..., 125]`.
 */
export function dataRows(sheet: SheetGrid, headerRow: number): number[] {
	const lastRow = sheet.table?.lastRow ?? sheet.rows.length;
	const rows: number[] = [];
	for (let row = headerRow + 1; row <= lastRow; row++) rows.push(row);
	return rows;
}

/**
 * The text of a cell, trimmed; null when blank. A number is read as its digits.
 *
 * Example: `textIn({ value: "  Pix ", formula: false })` → `"Pix"`.
 */
export function textIn(cell: GridCell): string | null {
	if (isBlank(cell)) return null;
	if (typeof cell.value === "boolean") throw new CellProblem("texto inválido");
	return String(cell.value).trim();
}

const DAY_MS = 86_400_000;
/** Serial 0 of the 1900 system; serials after the phantom 29/02/1900 line up with it. */
const EPOCH_1900 = Date.UTC(1899, 11, 30);
/** How many days the 1904 system starts after the 1900 one. */
const DAYS_1904 = 1462;
/** 01/03/1900: before it the 1900 system is off by one day (Lotus bug). */
const FIRST_SAFE_SERIAL = 61;
const BR_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function dateFromSerial(serial: number, date1904: boolean): IsoDate {
	const days = date1904 ? serial + DAYS_1904 : serial;
	if (!Number.isInteger(days) || days < FIRST_SAFE_SERIAL) {
		throw new CellProblem("data inválida (esperado um dia, sem hora)");
	}
	return new Date(EPOCH_1900 + days * DAY_MS).toISOString().slice(0, 10);
}

function dateFromText(text: string): IsoDate {
	const brazilian = BR_DATE.exec(text);
	const iso = brazilian ? `${brazilian[3]}-${brazilian[2]}-${brazilian[1]}` : text;
	if (!isIsoDate(iso)) {
		throw new CellProblem("data inválida (esperado DD/MM/AAAA)");
	}
	return iso;
}

/**
 * The calendar date of a cell: an Excel serial, "DD/MM/AAAA" or "AAAA-MM-DD".
 * Null when blank; anything else (a time of day, another text) is refused.
 *
 * Example: `dateIn({ value: 46100, formula: false }, false)` → `"2026-03-19"`.
 */
export function dateIn(cell: GridCell, date1904: boolean): IsoDate | null {
	if (isBlank(cell)) return null;
	if (typeof cell.value === "number") return dateFromSerial(cell.value, date1904);
	if (typeof cell.value === "string") return dateFromText(cell.value.trim());
	throw new CellProblem("data inválida");
}

/** How far from a whole number a float may be and still be that number. */
const FLOAT_NOISE = 1e-6;

/** The integer a float stands for, half away from zero; null when it is not near one. */
function wholeNumber(value: number): number | null {
	const rounded = value < 0 ? -Math.round(-value) : Math.round(value);
	return Math.abs(value - rounded) <= FLOAT_NOISE ? rounded : null;
}

/**
 * The amount of a cell in cents. Excel keeps 290.1 as 290.10000000000002: the
 * value is rounded to the cent, and refused when it has more than two decimals
 * (that would be guessing). A text is read as typed in Brazil ("1.234,56").
 *
 * Example: `centsIn({ value: 1234.56, formula: false })` → `123456`.
 */
export function centsIn(cell: GridCell): Cents | null {
	if (isBlank(cell)) return null;
	const cents =
		typeof cell.value === "number"
			? wholeNumber(cell.value * 100)
			: typeof cell.value === "string"
				? parseBRL(cell.value)
				: null;
	if (cents === null) {
		throw new CellProblem("valor inválido (esperado reais com até duas casas)");
	}
	return cents;
}

/**
 * The rate of a cell in basis points: Excel keeps 40% as 0.4.
 *
 * Example: `rateIn({ value: 0.06, formula: false })` → `600`.
 */
export function rateIn(cell: GridCell): BasisPoints | null {
	if (isBlank(cell)) return null;
	const rate = typeof cell.value === "number" ? wholeNumber(cell.value * 10_000) : null;
	if (rate === null || rate < 0 || rate > 10_000) {
		throw new CellProblem("percentual inválido (esperado de 0% a 100%)");
	}
	return rate;
}

/** A number a formula left in the cell; null when blank. */
export function numberIn(cell: GridCell): number | null {
	if (isBlank(cell)) return null;
	if (typeof cell.value !== "number" || !Number.isFinite(cell.value)) {
		throw new CellProblem("número inválido");
	}
	return cell.value;
}

/**
 * Runs the reading of one row and turns a `CellProblem` into a note about that
 * row. Answers null when the row was refused.
 *
 * Example: `readingRow(issues, "Atendimentos", 37, () => appointmentOf(...))`.
 */
export function readingRow<Result>(
	issues: RowNote[],
	sheet: string,
	row: number | null,
	read: () => Result,
): Result | null {
	try {
		return read();
	} catch (error) {
		if (!(error instanceof CellProblem)) throw error;
		issues.push({ sheet, row, message: error.message });
		return null;
	}
}

/**
 * Checks that the header row still says what the import expects in each
 * column it reads, so a rearranged sheet is refused instead of misread.
 * `expected` maps a column letter to how the header starts.
 *
 * Example: `expectHeaders(sheet, 3, { B: "Data", C: "Paciente" })`.
 */
export function expectHeaders(
	sheet: SheetGrid,
	headerRow: number,
	expected: Record<string, string>,
): void {
	for (const [column, title] of Object.entries(expected)) {
		const found = searchKey(String(cellAt(sheet, headerRow, column).value ?? ""));
		if (found.startsWith(searchKey(title))) continue;
		throw new CellProblem(
			`cabeçalho inesperado na coluna ${column} (esperado "${title}")`,
		);
	}
}

/** Where the rows of a table sheet are and which columns a person types. */
export interface TableLayout {
	headerRow: number;
	/** Column letter → how its header starts (`expectHeaders`). */
	headers: Record<string, string>;
	/** A row with none of these filled is not a row of data. */
	typedColumns: readonly string[];
}

/**
 * Warns about text where a date or an amount is expected: the import reads
 * what the text says ("1.234,56", "19/03/2026"), but the sheet's own formulas
 * may have ignored the cell, so the row deserves a look.
 *
 * Example: `warnTextCells(sheet, { headerRow: 3, columns: ["B", "F"] }, warnings)`.
 */
export function warnTextCells(
	sheet: SheetGrid,
	where: { headerRow: number; columns: readonly string[] },
	warnings: RowNote[],
): void {
	for (const row of dataRows(sheet, where.headerRow)) {
		const asText = where.columns.filter((column) => {
			const cell = typedCell(cellAt(sheet, row, column));
			return typeof cell.value === "string" && !isBlank(cell);
		});
		if (asText.length === 0) continue;
		warnings.push({
			sheet: sheet.name,
			row,
			message: `texto onde se espera data ou valor (coluna ${asText.join(", ")}): lido como está escrito, mas as fórmulas da planilha podem não ter contado a célula`,
		});
	}
}

/** Whether any column a person types is filled in that row. */
export function hasTypedCells(
	sheet: SheetGrid,
	row: number,
	columns: readonly string[],
): boolean {
	return columns.some((column) => !isBlank(typedCell(cellAt(sheet, row, column))));
}

/**
 * Reads every filled row of a table sheet with `readRow`. A header that moved
 * refuses the whole sheet; a row that cannot be read goes to `issues` by row
 * number and is left out.
 *
 * Example: `readTableRows(sheet, LAYOUT, issues, (row) => receiptAt(sheet, row))`.
 */
export function readTableRows<Row>(
	sheet: SheetGrid,
	layout: TableLayout,
	issues: RowNote[],
	readRow: (row: number) => Row,
): Row[] {
	const headersFit = readingRow(issues, sheet.name, layout.headerRow, () => {
		expectHeaders(sheet, layout.headerRow, layout.headers);
		return true;
	});
	if (!headersFit) return [];
	const rows: Row[] = [];
	for (const row of dataRows(sheet, layout.headerRow)) {
		if (!hasTypedCells(sheet, row, layout.typedColumns)) continue;
		const read = readingRow(issues, sheet.name, row, () => readRow(row));
		if (read) rows.push(read);
	}
	return rows;
}

/** "Atendimentos, linha 37: data inválida" — never anything the row holds. */
export function formatRowNote(note: RowNote): string {
	if (note.sheet === null) return note.message;
	const where = note.row === null ? note.sheet : `${note.sheet}, linha ${note.row}`;
	return `${where}: ${note.message}`;
}
