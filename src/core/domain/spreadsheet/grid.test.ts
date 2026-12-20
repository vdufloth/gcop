import { describe, expect, it } from "vitest";
import {
	CellProblem,
	cellAt,
	centsIn,
	columnIndex,
	dataRows,
	dateIn,
	expectHeaders,
	formatRowNote,
	type GridCell,
	type GridValue,
	rateIn,
	readingRow,
	type SheetGrid,
	textIn,
	typedCell,
} from "./grid.ts";

const typed = (value: GridValue): GridCell => ({ value, formula: false });
const computed = (value: GridValue): GridCell => ({ value, formula: true });

describe("columnIndex and cellAt", () => {
	it("reads letters as columns", () => {
		expect(columnIndex("A")).toBe(0);
		expect(columnIndex("Q")).toBe(16);
		expect(columnIndex("AB")).toBe(27);
		expect(() => columnIndex("a1")).toThrow(/Column must be letters/);
	});

	it("answers an empty cell outside the sheet", () => {
		const sheet: SheetGrid = { name: "Aba", rows: [[typed("x")]], table: null };
		expect(cellAt(sheet, 1, "A").value).toBe("x");
		expect(cellAt(sheet, 9, "Z")).toEqual({ value: null, formula: false });
	});
});

describe("dataRows", () => {
	it("stops at the end of the table, leaving the totals row out", () => {
		const rows = Array.from({ length: 8 }, () => [typed("x")]);
		const withTable: SheetGrid = {
			name: "Aba",
			rows,
			table: { headerRow: 3, lastRow: 6 },
		};
		expect(dataRows(withTable, 3)).toEqual([4, 5, 6]);
		expect(dataRows({ ...withTable, table: null }, 3)).toEqual([4, 5, 6, 7, 8]);
	});
});

describe("textIn and typedCell", () => {
	it("trims and treats blank text as empty", () => {
		expect(textIn(typed("  Pix "))).toBe("Pix");
		expect(textIn(typed("   "))).toBeNull();
		expect(textIn(typed(null))).toBeNull();
		expect(textIn(typed(12))).toBe("12");
	});

	it("ignores what a formula computed when asked for typed values", () => {
		expect(typedCell(computed(250)).value).toBeNull();
		expect(typedCell(typed(250)).value).toBe(250);
	});
});

describe("dateIn", () => {
	it("converts Excel serials of both date systems", () => {
		expect(dateIn(typed(46100), false)).toBe("2026-03-19");
		expect(dateIn(typed(46023), false)).toBe("2026-01-01");
		expect(dateIn(typed(46100 - 1462), true)).toBe("2026-03-19");
	});

	it("reads dates typed as text", () => {
		expect(dateIn(typed("19/03/2026"), false)).toBe("2026-03-19");
		expect(dateIn(typed(" 2026-03-19 "), false)).toBe("2026-03-19");
	});

	it("refuses what is not a calendar day instead of guessing", () => {
		expect(() => dateIn(typed(46100.5), false)).toThrow(CellProblem);
		expect(() => dateIn(typed("31/02/2026"), false)).toThrow(CellProblem);
		expect(() => dateIn(typed("março"), false)).toThrow(CellProblem);
		expect(() => dateIn(typed(3), false)).toThrow(CellProblem);
		expect(() => dateIn(typed(true), false)).toThrow(CellProblem);
		expect(dateIn(typed(""), false)).toBeNull();
	});
});

describe("centsIn", () => {
	it("rounds away the noise of a float", () => {
		expect(centsIn(typed(1234.56))).toBe(123456);
		expect(centsIn(typed(70.1))).toBe(7010);
		expect(centsIn(typed(0.1 + 0.2))).toBe(30);
		expect(centsIn(typed(-12.5))).toBe(-1250);
	});

	it("refuses more than two decimals", () => {
		expect(() => centsIn(typed(10.005))).toThrow(CellProblem);
		expect(() => centsIn(typed(12.3456))).toThrow(CellProblem);
	});

	it("reads an amount typed as text the Brazilian way", () => {
		expect(centsIn(typed("1.234,56"))).toBe(123456);
		expect(() => centsIn(typed("duzentos"))).toThrow(CellProblem);
		expect(centsIn(typed(null))).toBeNull();
	});
});

describe("rateIn", () => {
	it("turns a fraction into basis points", () => {
		expect(rateIn(typed(0.4))).toBe(4000);
		expect(rateIn(typed(0.06))).toBe(600);
		expect(rateIn(typed(0))).toBe(0);
	});

	it("refuses rates outside 0–100% and text", () => {
		expect(() => rateIn(typed(40))).toThrow(CellProblem);
		expect(() => rateIn(typed(-0.1))).toThrow(CellProblem);
		expect(() => rateIn(typed("40%"))).toThrow(CellProblem);
	});
});

describe("readingRow and formatRowNote", () => {
	it("turns a cell problem into a note with sheet and row only", () => {
		const issues: Parameters<typeof readingRow>[0] = [];
		const read = readingRow(issues, "Atendimentos", 37, () =>
			dateIn(typed("x"), false),
		);
		expect(read).toBeNull();
		expect(issues.map(formatRowNote)).toEqual([
			"Atendimentos, linha 37: data inválida (esperado DD/MM/AAAA)",
		]);
	});

	it("lets any other error through", () => {
		expect(() =>
			readingRow([], "Aba", 1, () => {
				throw new TypeError("boom");
			}),
		).toThrow(TypeError);
	});

	it("formats notes about a sheet or about the whole workbook", () => {
		expect(
			formatRowNote({ sheet: "Retornos", row: null, message: "aba não encontrada" }),
		).toBe("Retornos: aba não encontrada");
		expect(formatRowNote({ sheet: null, row: null, message: "Tudo certo." })).toBe(
			"Tudo certo.",
		);
	});
});

describe("expectHeaders", () => {
	const sheet: SheetGrid = {
		name: "Aba",
		rows: [[typed("Data"), typed("Valor do Serviço (R$)")]],
		table: null,
	};

	it("accepts headers that start as expected, accents and case aside", () => {
		expect(() =>
			expectHeaders(sheet, 1, { A: "data", B: "Valor do Servico" }),
		).not.toThrow();
	});

	it("refuses a column that moved", () => {
		expect(() => expectHeaders(sheet, 1, { A: "Paciente" })).toThrow(
			'cabeçalho inesperado na coluna A (esperado "Paciente")',
		);
	});
});
