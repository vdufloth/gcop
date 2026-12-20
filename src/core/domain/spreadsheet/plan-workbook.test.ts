import { describe, expect, it } from "vitest";
import {
	CONTRACT_PROCEDURE,
	type ExampleData,
	exampleData,
	exampleWorkbook,
	nth,
	putCell,
} from "../../../test-support/spreadsheet-fixture.ts";
import { formatRowNote } from "./grid.ts";
import type { SpreadsheetImportOptions, SpreadsheetPlanning } from "./plan.ts";
import { planSpreadsheetImport } from "./plan-workbook.ts";

const OPTIONS: SpreadsheetImportOptions = {
	contractProcedure: CONTRACT_PROCEDURE,
	skipWithoutAmount: false,
};

function planning(
	edit: (data: ExampleData) => void = () => {},
	options: Partial<SpreadsheetImportOptions> = {},
): SpreadsheetPlanning {
	const data = exampleData();
	edit(data);
	return planSpreadsheetImport(exampleWorkbook(data), { ...OPTIONS, ...options });
}

const texts = (notes: SpreadsheetPlanning["issues"]) => notes.map(formatRowNote);

describe("planSpreadsheetImport: the example workbook", () => {
	const { plan, issues, warnings } = planning();

	it("has nothing to refuse", () => {
		expect(issues).toEqual([]);
		expect(plan).not.toBeNull();
	});

	it("reads the parameters", () => {
		expect(plan?.parameters).toMatchObject({
			year: 2026,
			taxRateBps: 600,
			followUpAlertDays: 15,
			partners: [
				{ name: "Parceira A", commissionRateBps: 4000 },
				{ name: "Parceira B", commissionRateBps: 3000 },
			],
		});
	});

	it("keeps one patient per name, accents, case and spaces aside", () => {
		expect(plan?.patients.map((patient) => patient.key)).toEqual([
			"paciente teste",
			"outra paciente",
			"paciente novo",
		]);
		expect(plan?.patients[0]).toMatchObject({ name: "Paciente Teste", row: 4 });
	});

	it("turns the contract procedure into a contract of a payer", () => {
		expect(plan?.payers.map((payer) => payer.name)).toEqual(["Prefeitura Exemplo"]);
		expect(plan?.entries[2]).toMatchObject({
			kind: "contract",
			personKey: "prefeitura exemplo",
			procedure: null,
			description: CONTRACT_PROCEDURE,
			amountCents: 100010,
			hasInvoice: true,
		});
		expect(plan?.procedures).toEqual(["Consulta", "Restauração"]);
	});

	it("freezes the partner's rate of the parameters sheet on each entry", () => {
		expect(
			plan?.entries.map((entry) => [entry.partner, entry.commissionRateBps]),
		).toEqual([
			["Parceira A", 4000],
			[null, 0],
			[null, 0],
			["Parceira B", 3000],
		]);
	});

	it("reads dates as serials or as text, and money in cents", () => {
		expect(plan?.entries.map((entry) => entry.date)).toEqual([
			"2026-03-10",
			"2026-03-20",
			"2026-04-05",
			"2026-04-15",
		]);
		expect(plan?.entries[1]?.amountCents).toBe(33333);
		expect(plan?.entries[0]).toMatchObject({ materialCents: 1000, hasInvoice: true });
	});

	it("links receipts to the row of their appointment and collects new payment methods", () => {
		expect(plan?.receipts.map((receipt) => [receipt.row, receipt.entryRow])).toEqual([
			[4, 4],
			[5, 5],
			[6, 6],
			[7, 7],
		]);
		expect(plan?.paymentMethods).toEqual(["Dinheiro", "Pix", "Transferência"]);
	});

	it("links follow-ups to the appointment, or to the typed patient alone", () => {
		expect(plan?.followUps).toEqual([
			{
				row: 4,
				patientKey: "paciente teste",
				entryRow: 4,
				dueDate: "2026-09-10",
				status: "attended",
			},
			{
				row: 5,
				patientKey: "outra paciente",
				entryRow: 7,
				dueDate: "2027-01-10",
				status: "scheduled",
			},
			{
				row: 6,
				patientKey: "outra paciente",
				entryRow: 7,
				dueDate: "2026-12-01",
				status: "unscheduled",
			},
			{
				row: 7,
				patientKey: "paciente novo",
				entryRow: null,
				dueDate: null,
				status: "dropped",
			},
		]);
		expect(texts(warnings)).toEqual([
			"Atendimentos, linha 7: texto onde se espera data ou valor (coluna B): lido como está escrito, mas as fórmulas da planilha podem não ter contado a célula",
			"Retornos, linha 7: ID do atendimento não encontrado na aba Atendimentos: o retorno fica só com o paciente digitado na linha, que não está na aba Atendimentos e será cadastrado",
		]);
	});

	it("takes only typed month amounts of a fixed cost, not the formula of the standard", () => {
		expect(plan?.fixedCosts).toEqual([
			{
				row: 5,
				description: "Aluguel",
				category: "Estrutura",
				defaultCents: 100000,
				typedMonths: [{ month: "2026-03", amountCents: 120000 }],
			},
			{
				row: 6,
				description: "Internet",
				category: null,
				defaultCents: null,
				typedMonths: [{ month: "2026-06", amountCents: 8990 }],
			},
		]);
	});

	it("reads what the workbook computed, for the parity check", () => {
		expect(plan?.expectationIssues).toEqual([]);
		expect(plan?.expectation?.followUpPanel).toEqual({
			overdue: 1,
			unscheduled: 1,
			scheduled: 1,
			attended: 1,
			dropped: 1,
		});
		expect(plan?.expectation?.followUpsComputedOn).toBe("2026-12-10");
		expect(plan?.expectation?.summary.months).toHaveLength(12);
		expect(plan?.expectation?.partnerReport).toMatchObject({
			kind: "read",
			report: { month: "2026-03", partner: "Parceira A", total: 94 },
		});
	});
});

describe("planSpreadsheetImport: rows it refuses", () => {
	it("names sheet and row, never what the row holds", () => {
		const { plan, issues } = planning((data) => {
			Object.assign(nth(data.appointments, 0), {
				date: "2026-02-30",
				dateAsText: true,
			});
			nth(data.appointments, 1).amount = 10.005;
			nth(data.appointments, 3).invoice = "Talvez";
			nth(data.receipts, 0).appointmentId = "ninguem-009";
			nth(data.followUps, 1).status = "Remarcado";
		});
		expect(plan).toBeNull();
		expect(texts(issues)).toEqual([
			"Atendimentos, linha 4: data inválida (esperado DD/MM/AAAA)",
			"Atendimentos, linha 5: valor inválido (esperado reais com até duas casas)",
			'Atendimentos, linha 7: nota fiscal inválida (esperado "Sim" ou "Não")',
			"Recebimentos, linha 4: ID do atendimento não encontrado na aba Atendimentos",
			'Retornos, linha 5: status inválido (esperado "Não Agendado", "Agendado", "Compareceu" ou "Desistiu")',
		]);
		expect(JSON.stringify(issues)).not.toMatch(/Paciente|Prefeitura|ninguem/);
	});

	it("refuses a partner that is not on the parameters sheet", () => {
		const { issues } = planning((data) => {
			nth(data.appointments, 0).partner = "Parceira C";
		});
		expect(texts(issues)).toContain(
			"Atendimentos, linha 4: parceiro não está na aba Parâmetros",
		);
	});

	it("refuses dates outside the workbook's year and amounts that make no sense", () => {
		const { issues } = planning((data) => {
			nth(data.appointments, 0).date = "2025-12-31";
			nth(data.appointments, 1).amount = -5;
			nth(data.appointments, 3).material = 500;
			nth(data.receipts, 2).amount = 0;
		});
		expect(texts(issues)).toEqual([
			"Atendimentos, linha 4: data fora de 2026",
			"Atendimentos, linha 5: valor do serviço deve ser maior que zero",
			"Atendimentos, linha 7: material a repassar maior que o valor do serviço",
			"Recebimentos, linha 6: valor recebido deve ser maior que zero",
		]);
	});

	it("refuses two rows with the same visible id", () => {
		const { issues } = planning((data) => {
			nth(data.appointments, 1).id = nth(data.appointments, 0).id;
		});
		expect(texts(issues)).toContain(
			"Atendimentos, linha 5: ID do atendimento repetido em outra linha",
		);
	});

	it("refuses a scheduled follow-up without a date and one of a contract", () => {
		const { issues } = planning((data) => {
			nth(data.followUps, 1).due = null;
			nth(data.followUps, 0).appointmentId = "prefeitura-exemplo-001";
		});
		expect(texts(issues)).toEqual([
			"Retornos, linha 4: o ID é de um contrato, que não tem retorno",
			'Retornos, linha 5: status "Agendado" sem data prevista',
		]);
	});

	it("says when the contract procedure matches no row", () => {
		const { issues } = planning(() => {}, { contractProcedure: "Outro Contrato" });
		expect(texts(issues)).toEqual([
			"Atendimentos: nenhuma linha tem o procedimento informado como contrato",
		]);
	});

	it("says which sheet is missing or rearranged", () => {
		const grids = exampleWorkbook();
		grids.sheets = grids.sheets.filter((sheet) => sheet.name !== "Recebimentos");
		putCell(grids, "Atendimentos", "F3", { value: "Paciente", formula: false });
		expect(texts(planSpreadsheetImport(grids, OPTIONS).issues)).toEqual([
			'Atendimentos, linha 3: cabeçalho inesperado na coluna F (esperado "Valor do Serviço")',
			"Recebimentos: aba não encontrada",
		]);
	});
});

describe("planSpreadsheetImport: rows without amount", () => {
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
		data.receipts.push({
			date: "2026-05-05",
			appointmentId: "paciente-gratis-001",
			amount: null,
			method: null,
		});
		data.followUps.push({
			appointmentId: "paciente-gratis-001",
			typedPatient: null,
			due: "2026-11-05",
			status: "Compareceu",
		});
	};

	it("refuses them unless asked to leave them out", () => {
		const { plan, issues } = planning(unbilled);
		expect(plan).toBeNull();
		expect(texts(issues)).toEqual([
			"Atendimentos, linha 8: sem valor do serviço",
			"Recebimentos, linha 8: sem valor recebido",
		]);
		expect(issues.every((issue) => issue.code === "without_amount")).toBe(true);
	});

	it("leaves them out, keeps the patient and moves the follow-up to the patient", () => {
		const { plan, issues, warnings } = planning(unbilled, { skipWithoutAmount: true });
		expect(issues).toEqual([]);
		expect(plan?.entries).toHaveLength(4);
		expect(plan?.receipts).toHaveLength(4);
		expect(plan?.skippedAppointments).toEqual([{ row: 8, month: "2026-05" }]);
		expect(plan?.skippedReceipts).toBe(1);
		expect(plan?.patients.map((patient) => patient.key)).toContain("paciente gratis");
		expect(plan?.followUps[4]).toMatchObject({
			patientKey: "paciente gratis",
			entryRow: null,
			status: "attended",
		});
		expect(texts(warnings)).toContain(
			"Atendimentos, linha 8: sem valor do serviço: não vira lançamento (o paciente é cadastrado)",
		);
	});

	it("refuses money received for an appointment without amount", () => {
		const { issues } = planning(
			(data) => {
				unbilled(data);
				nth(data.receipts, 4).amount = 80;
			},
			{ skipWithoutAmount: true },
		);
		expect(texts(issues)).toEqual([
			"Recebimentos, linha 8: recebimento de um atendimento sem valor do serviço",
		]);
	});
});

describe("planSpreadsheetImport: what it decides and warns about", () => {
	it("imports an empty invoice cell as no invoice, as the sheet computed it", () => {
		const { plan, warnings } = planning((data) => {
			nth(data.appointments, 0).invoice = null;
		});
		expect(plan?.entries[0]?.hasInvoice).toBe(false);
		expect(texts(warnings)).toContain(
			'Atendimentos, linha 4: nota fiscal vazia: importado como "Não", que é como a planilha calculou',
		);
	});

	it("keeps a follow-up with the patient typed over another patient's appointment", () => {
		const { plan, warnings } = planning((data) => {
			nth(data.followUps, 0).typedPatient = "Outra Paciente";
		});
		expect(plan?.followUps[0]).toMatchObject({
			patientKey: "outra paciente",
			entryRow: null,
		});
		expect(texts(warnings)).toContain(
			"Retornos, linha 4: o paciente digitado não é o do atendimento do ID: o retorno fica só com o paciente digitado na linha",
		);
	});

	it("keeps the link when the typed patient is the appointment's, typed another way", () => {
		const { plan } = planning((data) => {
			nth(data.followUps, 0).typedPatient = "paciente teste ";
		});
		expect(plan?.followUps[0]).toMatchObject({
			patientKey: "paciente teste",
			entryRow: 4,
		});
	});

	it("points at names that look like the same patient, by row", () => {
		const { warnings } = planning((data) => {
			nth(data.appointments, 3).name = "Paciente Testi";
		});
		expect(texts(warnings)).toContain(
			"Atendimentos, linha 7: nome de paciente parecido com o de Atendimentos, linha 4: ficam como dois pacientes",
		);
	});

	it("has no expectation when the workbook has no computed summary", () => {
		const grids = exampleWorkbook();
		putCell(grids, "Resumo Mensal", "B6", { value: null, formula: true });
		const { plan, issues } = planSpreadsheetImport(grids, OPTIONS);
		expect(issues).toEqual([]);
		expect(plan?.expectation).toBeNull();
		expect(texts(plan?.expectationIssues ?? [])).toEqual([
			"Resumo Mensal, linha 6: sem valor calculado em B",
		]);
	});
});
