import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { SpreadsheetGrids } from "../../core/domain/spreadsheet/grid.ts";
import { importSpreadsheet } from "../../core/use-cases/spreadsheet-import.ts";
import { checkSpreadsheetParity } from "../../core/use-cases/spreadsheet-parity.ts";
import {
	parityHolds,
	parityReportLines,
} from "../../core/use-cases/spreadsheet-report.ts";
import {
	CONTRACT_PROCEDURE,
	exampleWorkbook,
} from "../../test-support/spreadsheet-fixture.ts";
import { createTestApp } from "../../test-support/test-app.ts";
import { xlsxBytes } from "../../test-support/xlsx-file.ts";
import { readWorkbookGrids } from "./workbook-grids.ts";

/** Rows padded to one width, as a file gives them back. */
function squared(grids: SpreadsheetGrids): SpreadsheetGrids {
	const sheets = grids.sheets.map((sheet) => {
		const width = Math.max(1, ...sheet.rows.map((row) => row.length));
		const rows = sheet.rows.map((row) =>
			Array.from(
				{ length: width },
				(_, index) => row[index] ?? { value: null, formula: false },
			),
		);
		return { ...sheet, rows };
	});
	return { ...grids, sheets };
}

describe("readWorkbookGrids", () => {
	it("reads values, cached formula results, formula flags and the table of each sheet", async () => {
		const example = exampleWorkbook();
		const read = await readWorkbookGrids(await xlsxBytes(example));
		expect(read).toEqual(squared(example));
	});

	it("keeps dates as serials and tells typed cells from computed ones", async () => {
		const read = await readWorkbookGrids(await xlsxBytes(exampleWorkbook()));
		const appointments = read.sheets.find((sheet) => sheet.name === "Atendimentos");
		expect(appointments?.table).toEqual({ headerRow: 3, lastRow: 8 });
		expect(appointments?.rows[3]?.slice(0, 2)).toEqual([
			{ value: "paciente-teste-001", formula: true },
			{ value: 46091, formula: false },
		]);
	});

	it("refuses bytes that are not a workbook", async () => {
		await expect(
			readWorkbookGrids(new TextEncoder().encode("não é planilha")),
		).rejects.toThrow();
	});
});

describe("import of a workbook file", () => {
	it("imports the example from .xlsx bytes and holds parity", async () => {
		const app = createTestApp();
		const context = await app.seedClinic("exemplo", "user-1");
		const workbook = await readWorkbookGrids(await xlsxBytes(exampleWorkbook()));
		const reading = { workbook, contractProcedure: CONTRACT_PROCEDURE };
		const imported = await importSpreadsheet(app.repos, context, reading);
		expect(imported.status).toBe("imported");
		expect(parityHolds(await checkSpreadsheetParity(app.repos, context, reading))).toBe(
			true,
		);
	});
});

/*
 * Parity against the real 2026 workbook. It holds real patients and amounts,
 * so it is never in the repository: the test runs only where GCOP_IMPORT_FILE
 * points at the file (and GCOP_IMPORT_CONTRACT_PROCEDURE names the procedure
 * that is a contract), into a database in memory, and prints differences only.
 *
 *   GCOP_IMPORT_FILE=/caminho/2026.xlsx GCOP_IMPORT_CONTRACT_PROCEDURE="..." \
 *     mise exec -- pnpm vitest run src/infra/xlsx
 */
const realFile = process.env.GCOP_IMPORT_FILE;

describe.skipIf(!realFile)("parity with the real 2026 workbook", () => {
	it("imports it and explains every difference", async () => {
		const app = createTestApp();
		const context = await app.seedClinic("exemplo", "user-1");
		const reading = {
			workbook: await readWorkbookGrids(await readFile(realFile as string)),
			contractProcedure: process.env.GCOP_IMPORT_CONTRACT_PROCEDURE,
			skipWithoutAmount: true,
		};
		const imported = await importSpreadsheet(app.repos, context, reading);
		// Sheet and row only; `imported` itself is never printed.
		expect(
			imported.issues.map((issue) => [issue.sheet, issue.row, issue.message]),
		).toEqual([]);
		const parity = await checkSpreadsheetParity(app.repos, context, reading);
		const unexplained = parityReportLines(parity).filter((line) =>
			line.includes("SEM EXPLICAÇÃO"),
		);
		expect(unexplained).toEqual([]);
		expect(parityHolds(parity)).toBe(true);
	});
});
