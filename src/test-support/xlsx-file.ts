import { writeXlsx } from "hucre/xlsx";
import type { SheetGrid, SpreadsheetGrids } from "../core/domain/spreadsheet/grid.ts";

/*
 * Writes invented grids as a real .xlsx, in memory, so tests can read a file
 * the way the import command does. Formula cells get a placeholder formula
 * with their value as the cached result, which is what Excel stores.
 */

const PLACEHOLDER_FORMULA = "0+0";

function tableOf(sheet: SheetGrid, width: number) {
	if (!sheet.table) return [];
	const { headerRow, lastRow } = sheet.table;
	const lastColumn = String.fromCharCode(64 + width);
	const titles = sheet.rows[headerRow - 1] ?? [];
	const columns = Array.from({ length: width }, (_, index) => ({
		name: String(titles[index]?.value ?? `Coluna ${index + 1}`),
	}));
	const name = sheet.name.replace(/\W/g, "");
	return [{ name, range: `A${headerRow}:${lastColumn}${lastRow}`, columns }];
}

function sheetOf(sheet: SheetGrid) {
	const width = Math.max(1, ...sheet.rows.map((row) => row.length));
	const rows = sheet.rows.map((row) =>
		Array.from({ length: width }, (_, index) => {
			const cell = row[index];
			if (!cell) return null;
			if (!cell.formula) return cell.value;
			return {
				value: cell.value,
				formula: PLACEHOLDER_FORMULA,
				formulaResult: cell.value,
			};
		}),
	);
	return { name: sheet.name, rows, tables: tableOf(sheet, width) };
}

/**
 * The bytes of an .xlsx holding the grids.
 *
 * Example: `await readWorkbookGrids(await xlsxBytes(exampleWorkbook()))`.
 */
export async function xlsxBytes(grids: SpreadsheetGrids): Promise<Uint8Array> {
	const written = await writeXlsx({ sheets: grids.sheets.map(sheetOf) });
	return written as Uint8Array;
}
