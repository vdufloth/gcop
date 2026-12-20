import { readXlsx } from "hucre/xlsx";
import type {
	GridCell,
	GridTable,
	GridValue,
	SheetGrid,
	SpreadsheetGrids,
} from "../../core/domain/spreadsheet/grid.ts";

/*
 * The only file that knows the .xlsx library. It turns a workbook into the
 * plain grids `core` reads: each cell with the value the file shows (for a
 * formula, the result Excel cached when it last saved) and whether a formula
 * computed it. Dates stay as Excel serials; `core` converts them.
 */

/** What the library hands back, as far as this file reads it. */
type XlsxWorkbook = Awaited<ReturnType<typeof readXlsx>>;
type XlsxSheet = XlsxWorkbook["sheets"][number];

const TABLE_RANGE = /^\$?[A-Z]+\$?(\d+):\$?[A-Z]+\$?(\d+)$/;

/** "A3:Q125" → header row 3, last row 125. */
function tableOf(sheet: XlsxSheet): GridTable | null {
	const range = sheet.tables?.[0]?.range;
	const rows = range ? TABLE_RANGE.exec(range) : null;
	return rows ? { headerRow: Number(rows[1]), lastRow: Number(rows[2]) } : null;
}

function gridValue(value: unknown): GridValue {
	if (value === null || value === undefined) return null;
	if (typeof value === "string" || typeof value === "boolean") return value;
	if (typeof value === "number") return Number.isFinite(value) ? value : null;
	// Rich text and anything else the library may model as an object.
	return String(value);
}

function gridOf(sheet: XlsxSheet): SheetGrid {
	const rows = sheet.rows.map((cells, rowIndex) =>
		cells.map((value, columnIndex): GridCell => {
			const detail = sheet.cells?.get(`${rowIndex},${columnIndex}`);
			// Cells of a shared formula carry no text of their own, only the type.
			const formula = detail?.type === "formula" || detail?.formula !== undefined;
			return { value: gridValue(value), formula };
		}),
	);
	return { name: sheet.name, rows, table: tableOf(sheet) };
}

/**
 * Reads the bytes of an .xlsx file into plain grids. Nothing is written and
 * nothing is kept: the caller holds the only copy.
 *
 * Example: `await readWorkbookGrids(await readFile(path))`.
 */
export async function readWorkbookGrids(bytes: Uint8Array): Promise<SpreadsheetGrids> {
	const workbook = await readXlsx(bytes, { dates: "serial" });
	return {
		date1904: workbook.dateSystem === "1904",
		sheets: workbook.sheets.map(gridOf),
	};
}
