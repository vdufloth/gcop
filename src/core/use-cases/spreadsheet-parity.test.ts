import { beforeEach, describe, expect, it } from "vitest";
import {
	CONTRACT_PROCEDURE,
	type ExampleData,
	exampleData,
	exampleWorkbook,
	nth,
	putCell,
} from "../../test-support/spreadsheet-fixture.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { SpreadsheetGrids } from "../domain/spreadsheet/grid.ts";
import type { ClinicContext } from "./context.ts";
import { importSpreadsheet } from "./spreadsheet-import.ts";
import {
	checkSpreadsheetParity,
	type SpreadsheetParityResult,
} from "./spreadsheet-parity.ts";
import { parityHolds, parityReportLines } from "./spreadsheet-report.ts";
import { getYearlyStatement } from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
});

const OPTIONS = { contractProcedure: CONTRACT_PROCEDURE, skipWithoutAmount: true };

function workbookWith(edit: (data: ExampleData) => void = () => {}): SpreadsheetGrids {
	const data = exampleData();
	edit(data);
	return exampleWorkbook(data);
}

async function importing(edit: (data: ExampleData) => void = () => {}): Promise<void> {
	const workbook = workbookWith(edit);
	const result = await importSpreadsheet(app.repos, context, { workbook, ...OPTIONS });
	expect(result.status).toBe("imported");
}

function checkWorkbook(workbook: SpreadsheetGrids): Promise<SpreadsheetParityResult> {
	return checkSpreadsheetParity(app.repos, context, { workbook, ...OPTIONS });
}

const check = (edit: (data: ExampleData) => void = () => {}) =>
	checkWorkbook(workbookWith(edit));

describe("checkSpreadsheetParity", () => {
	it("explains every difference of the imported example", async () => {
		await importing();
		const result = await check();
		expect(parityHolds(result)).toBe(true);
		if (result.status !== "compared") throw new Error("expected a comparison");
		// 1000,10 with invoice at 6% is 60,006 in the sheet and 60,01 in the system.
		expect(result.report.differences).toEqual(
			["2026-04", "total"].flatMap((scope) => [
				{
					scope,
					column: "imposto",
					difference: expect.closeTo(0.004, 6),
					unit: "money",
					cause: "rounding",
				},
				{
					scope,
					column: "lucro antes dos custos",
					difference: expect.closeTo(-0.004, 6),
					unit: "money",
					cause: "rounding",
				},
				{
					scope,
					column: "lucro líquido",
					difference: expect.closeTo(-0.004, 6),
					unit: "money",
					cause: "rounding",
				},
			]),
		);
		expect(result.report.compared).toBeGreaterThan(150);
	});

	it("matches the yearly statement the screens show", async () => {
		await importing();
		const statement = await getYearlyStatement(app.repos, context, { year: 2026 });
		expect(statement.totals).toMatchObject({
			revenueCents: 21000 + 33333 + 100010 + 17000,
			receivedCents: 21000 + 33333 + 100010 + 6000,
			nettedOpenCents: 11000,
			taxCents: 1260 + 6001 + 360,
			entryCount: 4,
		});
	});

	it("flags a difference nothing explains", async () => {
		await importing();
		// The workbook being compared has a receipt the clinic does not have.
		const result = await check((data) => {
			data.receipts.push({
				date: "2026-05-20",
				appointmentId: "outra-paciente-001",
				amount: 25,
				method: null,
			});
		});
		expect(parityHolds(result)).toBe(false);
		const lines = parityReportLines(result);
		expect(lines).toContain("  2026-05, recebido: -25,0000 — SEM EXPLICAÇÃO");
		expect(lines.at(-1)).toMatch(/SEM EXPLICAÇÃO\.$/);
	});

	it("counts rows without amount as a known difference", async () => {
		const unbilled = (data: ExampleData) => {
			data.appointments.push({
				id: "paciente-gratis-001",
				date: "2026-05-05",
				name: "Paciente Grátis",
				procedure: null,
				partner: null,
				amount: null,
				invoice: null,
				material: null,
				notes: null,
			});
		};
		await importing(unbilled);
		const result = await check(unbilled);
		expect(parityHolds(result)).toBe(true);
		expect(parityReportLines(result)).toContain(
			"  2026-05, atendimentos: -1 — linhas sem valor, que a planilha conta e a importação deixa de fora",
		);
	});

	it("says a material without partner is a line the sheet does not have", async () => {
		const edit = (data: ExampleData) => {
			nth(data.appointments, 1).material = 20;
		};
		await importing(edit);
		const result = await check(edit);
		expect(parityHolds(result)).toBe(true);
		if (result.status !== "compared") throw new Error("expected a comparison");
		expect(result.report.notes).toEqual([
			{ month: "2026-03", kind: "material_without_partner" },
		]);
		const lines = parityReportLines(result);
		expect(lines).toContain("Diferenças de regra, por definição:");
		expect(lines.find((line) => line.startsWith("  2026-03: há material"))).toMatch(
			/^ {2}2026-03: há material de lançamento sem parceiro: [^0-9]+$/,
		);
	});

	it("is refused when the workbook has no computed summary", async () => {
		const workbook = exampleWorkbook();
		putCell(workbook, "Resumo Mensal", "B6", { value: null, formula: true });
		const result = await checkWorkbook(workbook);
		expect(parityHolds(result)).toBe(false);
		expect(parityReportLines(result)).toEqual([
			"Problemas (1):",
			"  Resumo Mensal, linha 6: sem valor calculado em B",
			"Paridade não conferida.",
		]);
	});
});

describe("checkSpreadsheetParity: rounding is proven, not bounded", () => {
	/** A month full of receipts without invoice around one small entry. */
	const padded = (invoice: string) => (data: ExampleData) => {
		const visits = Array.from({ length: 30 }, (_, index) => index + 1);
		for (const visit of ["pequeno", ...visits]) {
			const id = `paciente-${visit}-001`;
			data.appointments.push({
				id,
				date: "2026-07-10",
				name: `Paciente Número ${visit}`,
				procedure: "Consulta",
				partner: null,
				amount: visit === "pequeno" ? 1 : 100,
				invoice: visit === "pequeno" ? invoice : "Não",
				material: null,
				notes: null,
			});
			const amount = visit === "pequeno" ? 1 : 100;
			data.receipts.push({
				date: "2026-07-10",
				appointmentId: id,
				amount,
				method: null,
			});
		}
	};

	it("does not call a wrong invoice flag on a small entry rounding", async () => {
		await importing(padded("Não"));
		// The workbook taxes the small entry; the clinic's copy of it does not.
		const result = await check(padded("Sim"));
		expect(parityHolds(result)).toBe(false);
		const lines = parityReportLines(result);
		expect(lines).toContain("  2026-07, imposto: -0,0600 — SEM EXPLICAÇÃO");
		expect(lines.at(-1)).toBe("6 diferenças SEM EXPLICAÇÃO.");
	});

	it("holds for the same padded month when the flags agree", async () => {
		await importing(padded("Sim"));
		expect(parityHolds(await check(padded("Sim")))).toBe(true);
	});
});

describe("parityReportLines: nothing but differences", () => {
	/** Overpayment, material without partner and a commission that does not round evenly. */
	const mixed = (data: ExampleData) => {
		nth(data.appointments, 1).material = 20;
		data.receipts.push({
			date: "2026-03-12",
			appointmentId: "paciente-teste-001",
			amount: 33.33,
			method: null,
		});
	};

	it("names no partner and prints no total", async () => {
		await importing(mixed);
		const result = await check(mixed);
		expect(parityHolds(result)).toBe(true);
		const lines = parityReportLines(result);
		const text = lines.join("\n");
		expect(text).not.toMatch(/Parceira|Paciente|Prefeitura/);
		expect(text).toContain("  2026-03, repasse parceiro 1: -0,0020 — arredondamento");
		expect(text).toContain(
			"  2026-03, relatório do parceiro selecionado: comissões: -0,0020",
		);
		expect(text).toContain("  2026-03: há valor pago a mais");
		expect(text).toContain("  2026-03: há material de lançamento sem parceiro");
		// Every amount printed is a fraction of a cent: no total, no value of a row.
		const amounts = [...text.matchAll(/[+-](\d+),(\d{4})/g)];
		expect(amounts.length).toBeGreaterThan(0);
		expect(
			amounts.every(([, reais, rest]) => reais === "0" && Number(rest) < 100),
		).toBe(true);
		expect(text.replace(/[+-]\d+,\d{4}/g, "")).not.toMatch(/\d,\d/);
	});

	it("counts as equal only what was compared and is equal", async () => {
		await importing(mixed);
		const result = await check(mixed);
		if (result.status !== "compared") throw new Error("expected a comparison");
		const { compared, differences, notes } = result.report;
		expect(notes).toHaveLength(2);
		expect(parityReportLines(result)[0]).toBe(
			`Paridade de 2026: ${compared} números comparados, ${compared - differences.length} iguais.`,
		);
		expect(differences.every((line) => line.cause === "rounding")).toBe(true);
	});
});

describe("checkSpreadsheetParity: what was not compared is said", () => {
	it("says so when the follow-up rows disagree on the day", async () => {
		await importing();
		const workbook = workbookWith();
		putCell(workbook, "Retornos", "H5", { value: 1, formula: true });
		const result = await checkWorkbook(workbook);
		expect(parityHolds(result)).toBe(true);
		const lines = parityReportLines(result);
		expect(lines).toContain("Não comparado:");
		expect(lines.some((line) => line.startsWith("  retornos atrasados:"))).toBe(true);
		expect(lines.at(-1)).toMatch(
			/conferência está incompleta: 1 comparação não foi feita\.$/,
		);
		expect(lines).not.toContain("Todas as diferenças têm causa conhecida.");
	});

	it("says so when the partner report names a partner the clinic does not have", async () => {
		await importing();
		const workbook = workbookWith();
		putCell(workbook, "Relatório Parceiro", "C5", {
			value: "Parceira C",
			formula: false,
		});
		const result = await checkWorkbook(workbook);
		const lines = parityReportLines(result);
		expect(lines).toContain(
			"  relatório do parceiro selecionado: o parceiro não existe na clínica",
		);
		expect(lines.join("\n")).not.toContain("Parceira");
	});

	it("says so when the partner report has no selection", async () => {
		await importing();
		const workbook = workbookWith();
		putCell(workbook, "Relatório Parceiro", "C5", { value: null, formula: false });
		const lines = parityReportLines(await checkWorkbook(workbook));
		expect(lines).toContain(
			"  relatório do parceiro selecionado: sem mês ou parceiro selecionado",
		);
	});

	it("is refused when the fixed costs sheet has no row of totals", async () => {
		await importing();
		const workbook = workbookWith();
		putCell(workbook, "Custos Fixos", "A8", { value: "Soma", formula: false });
		const result = await checkWorkbook(workbook);
		expect(parityHolds(result)).toBe(false);
		expect(parityReportLines(result)).toEqual([
			"Problemas (1):",
			'  Custos Fixos: linha "TOTAL DO MÊS" não encontrada: sem os totais calculados não há como conferir os custos fixos',
			"Paridade não conferida.",
		]);
	});
});
