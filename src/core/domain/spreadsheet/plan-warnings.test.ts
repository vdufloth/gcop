import { describe, expect, it } from "vitest";
import {
	CONTRACT_PROCEDURE,
	type ExampleData,
	exampleData,
	exampleWorkbook,
	nth,
	putCell,
} from "../../../test-support/spreadsheet-fixture.ts";
import { formatRowNote, type SpreadsheetGrids } from "./grid.ts";
import type { SpreadsheetPlanning } from "./plan.ts";
import { planSpreadsheetImport } from "./plan-workbook.ts";

const OPTIONS = { contractProcedure: CONTRACT_PROCEDURE, skipWithoutAmount: true };

function workbookWith(edit: (data: ExampleData) => void = () => {}): SpreadsheetGrids {
	const data = exampleData();
	edit(data);
	return exampleWorkbook(data);
}

const planOf = (workbook: SpreadsheetGrids) => planSpreadsheetImport(workbook, OPTIONS);
const texts = (notes: SpreadsheetPlanning["issues"]) => notes.map(formatRowNote);

describe("planSpreadsheetImport: the fixed costs sheet's row of totals", () => {
	it("keeps a cost whose description starts with Total as a cost", () => {
		const { plan, issues } = planOf(
			workbookWith((data) => {
				nth(data.costs, 0).description = "Total Telecom";
			}),
		);
		expect(issues).toEqual([]);
		expect(plan?.fixedCosts.map((cost) => cost.description)).toEqual([
			"Total Telecom",
			"Internet",
		]);
		expect(plan?.expectation?.fixedCostTotals).toHaveLength(12);
	});

	it("warns when the totals are not found, and has nothing to compare them with", () => {
		const workbook = workbookWith();
		putCell(workbook, "Custos Fixos", "A6", { value: "Total do mês", formula: false });
		putCell(workbook, "Custos Fixos", "A8", { value: "Soma", formula: false });
		const { plan, warnings } = planOf(workbook);
		expect(plan?.fixedCosts.map((cost) => cost.row)).toEqual([5, 6, 8]);
		expect(texts(warnings)).toContain(
			'Custos Fixos: linha "TOTAL DO MÊS" não encontrada: confira se a linha de totais não foi importada como um custo',
		);
		expect(plan?.expectation).toBeNull();
		expect(texts(plan?.expectationIssues ?? [])).toEqual([
			'Custos Fixos: linha "TOTAL DO MÊS" não encontrada: sem os totais calculados não há como conferir os custos fixos',
		]);
	});

	it("refuses a cost typed below the row of totals", () => {
		const workbook = workbookWith();
		const costs = workbook.sheets.find((sheet) => sheet.name === "Custos Fixos");
		costs?.rows.push([
			{ value: "Seguro", formula: false },
			{ value: null, formula: false },
			{ value: 50, formula: false },
		]);
		const { plan, issues } = planOf(workbook);
		expect(plan).toBeNull();
		expect(texts(issues)).toEqual([
			"Custos Fixos, linha 9: linha preenchida abaixo da linha de totais (linha 8): mova o custo para cima dela ou apague a linha",
		]);
	});
});

describe("planSpreadsheetImport: more it warns about", () => {
	it("warns about text where an amount is expected, by row and column", () => {
		const workbook = workbookWith();
		putCell(workbook, "Recebimentos", "E5", { value: "333,33", formula: false });
		putCell(workbook, "Custos Fixos", "C5", { value: "1.000,00", formula: false });
		const { plan, warnings } = planOf(workbook);
		expect(nth(plan?.receipts ?? [], 1).amountCents).toBe(33333);
		expect(texts(warnings).filter((text) => text.includes("texto onde"))).toEqual([
			"Atendimentos, linha 7: texto onde se espera data ou valor (coluna B): lido como está escrito, mas as fórmulas da planilha podem não ter contado a célula",
			"Custos Fixos, linha 5: texto onde se espera data ou valor (coluna C): lido como está escrito, mas as fórmulas da planilha podem não ter contado a célula",
			"Recebimentos, linha 5: texto onde se espera data ou valor (coluna E): lido como está escrito, mas as fórmulas da planilha podem não ter contado a célula",
		]);
	});

	it("warns about a receipt dated before its appointment", () => {
		const { plan, warnings } = planOf(
			workbookWith((data) => {
				nth(data.receipts, 0).date = "2026-03-01";
			}),
		);
		expect(plan?.receipts).toHaveLength(4);
		expect(texts(warnings)).toContain(
			"Recebimentos, linha 4: recebimento com data anterior à do atendimento (Atendimentos, linha 4): importado assim, confira as duas datas",
		);
	});

	it("says the payer is registered when a contract row has no amount", () => {
		const { warnings } = planOf(
			workbookWith((data) => {
				data.appointments.push({
					...nth(data.appointments, 2),
					id: "prefeitura-exemplo-002",
					date: "2026-06-05",
					amount: null,
				});
			}),
		);
		expect(texts(warnings)).toContain(
			"Atendimentos, linha 8: sem valor do serviço: não vira lançamento (o pagador é cadastrado)",
		);
	});
});
