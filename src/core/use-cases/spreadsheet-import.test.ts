import { beforeEach, describe, expect, it } from "vitest";
import {
	CONTRACT_PROCEDURE,
	type ExampleData,
	exampleData,
	exampleWorkbook,
	nth,
} from "../../test-support/spreadsheet-fixture.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { formatRowNote } from "../domain/spreadsheet/grid.ts";
import type { ClinicContext } from "./context.ts";
import { createEntry, listEntries } from "./entries.ts";
import { deleteExpense, listExpenses } from "./expenses.ts";
import { listFollowUps } from "./follow-ups.ts";
import { createPartner, listPartners } from "./partners.ts";
import { createPatient, searchPatients } from "./patients.ts";
import { listPayers } from "./payers.ts";
import { listPaymentMethods } from "./payment-methods.ts";
import { listProcedures } from "./procedures.ts";
import { listReceipts } from "./receipts.ts";
import {
	type ImportSpreadsheetInput,
	importSpreadsheet,
	type SpreadsheetImportResult,
} from "./spreadsheet-import.ts";
import { importReportLines } from "./spreadsheet-report.ts";

let app: TestApp;
let context: ClinicContext;
let other: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	other = await app.seedClinic("outra", "user-2");
});

function importing(
	edit: (data: ExampleData) => void = () => {},
	options: Partial<ImportSpreadsheetInput> = {},
	into: ClinicContext = context,
): Promise<SpreadsheetImportResult> {
	const data = exampleData();
	edit(data);
	return importSpreadsheet(app.repos, into, {
		workbook: exampleWorkbook(data),
		contractProcedure: CONTRACT_PROCEDURE,
		...options,
	});
}

/** How many records of each kind a clinic holds. */
async function recordCounts(of: ClinicContext): Promise<Record<string, number>> {
	const months = ["2026-03", "2026-04", "2026-05"];
	const entries = await Promise.all(
		months.map((month) => listEntries(app.repos, of, { month })),
	);
	const receipts = await Promise.all(
		months.map((month) => listReceipts(app.repos, of, { month })),
	);
	const followUps = await listFollowUps(app.repos, of);
	const series = await app.repos.expenseSeries.list(of.clinic.id);
	const size = (lists: { length: number }[]) =>
		lists.reduce((total, list) => total + list.length, 0);
	return {
		partners: (await listPartners(app.repos, of)).length,
		procedures: (await listProcedures(app.repos, of)).length,
		paymentMethods: (await listPaymentMethods(app.repos, of)).length,
		patients: (await searchPatients(app.repos, of, {})).patients.length,
		payers: (await listPayers(app.repos, of)).length,
		entries: size(entries.map((month) => month.entries)),
		receipts: size(receipts.map((month) => month.receipts)),
		followUps:
			followUps.counts.overdue +
			followUps.counts.upcoming +
			followUps.counts.undated +
			followUps.counts.later +
			followUps.counts.done,
		recurringExpenses: series.length,
	};
}

const IMPORTED = {
	partners: 2,
	procedures: 2,
	paymentMethods: 3,
	patients: 3,
	payers: 1,
	entries: 4,
	receipts: 4,
	followUps: 4,
	recurringExpenses: 1,
};
const NOTHING = Object.fromEntries(Object.keys(IMPORTED).map((key) => [key, 0]));

describe("importSpreadsheet: the example workbook", () => {
	it("writes every sheet through the use cases", async () => {
		const result = await importing();
		expect(result.status).toBe("imported");
		expect(result.issues).toEqual([]);
		expect(await recordCounts(context)).toEqual(IMPORTED);
		expect(result.created).toMatchObject({
			appointments: 3,
			contracts: 1,
			receipts: 4,
			followUps: 4,
			// The rent: January 2026 to December 2028 (the horizon seen from March 2027).
			// The internet has only June typed: one expense, not recurring.
			recurringExpenses: 1,
			expenses: 37,
		});
		expect(result.rows).toMatchObject({ appointments: 3, contracts: 1, patients: 3 });
	});

	it("registers one patient for a name typed two ways and links both appointments", async () => {
		await importing();
		const { patients } = await searchPatients(app.repos, context, {
			query: "paciente teste",
		});
		expect(patients.map((patient) => patient.name)).toEqual(["Paciente Teste"]);
		const march = await listEntries(app.repos, context, { month: "2026-03" });
		expect(march.entries.map((entry) => entry.patientName)).toEqual([
			"Paciente Teste",
			"Paciente Teste",
		]);
	});

	it("turns the contract procedure into a contract of a payer", async () => {
		await importing();
		const april = await listEntries(app.repos, context, { month: "2026-04" });
		const contract = april.entries.find((entry) => entry.kind === "contract");
		expect(contract).toMatchObject({
			payerName: "Prefeitura Exemplo",
			patientId: null,
			procedureId: null,
			description: CONTRACT_PROCEDURE,
			amountCents: 100010,
		});
		const procedures = await listProcedures(app.repos, context);
		expect(procedures.map((procedure) => procedure.name)).toEqual([
			"Consulta",
			"Restauração",
		]);
	});

	it("closes the follow-ups the sheet shows as closed and keeps the patient-only one", async () => {
		await importing();
		const board = await listFollowUps(app.repos, context);
		expect(board.counts).toMatchObject({ done: 2 });
		const statuses = [
			...board.done,
			...board.overdue,
			...board.upcoming,
			...board.later,
		]
			.map((followUp) => [
				followUp.patientName,
				followUp.status,
				followUp.entryId !== null,
			])
			.sort();
		expect(statuses).toEqual([
			["Outra Paciente", "scheduled", true],
			["Outra Paciente", "unscheduled", true],
			["Paciente Novo", "dropped", false],
			["Paciente Teste", "attended", true],
		]);
	});

	it("turns the fixed costs into monthly expenses from January of the year, typed months winning", async () => {
		await importing();
		const january = await listExpenses(app.repos, context, { month: "2026-01" });
		const march = await listExpenses(app.repos, context, { month: "2026-03" });
		const june = await listExpenses(app.repos, context, { month: "2026-06" });
		const rent = march.expenses.find((row) => row.description === "Aluguel");
		expect(january.totals.count).toBe(1);
		// Past months come out paid on the due date, the last day of the month.
		expect(rent).toMatchObject({
			amountCents: 120000,
			dueDate: "2026-03-31",
			paidDate: "2026-03-31",
			status: "paid",
		});
		expect(rent?.series).not.toBeNull();
		expect(june.totals.totalCents).toBe(100000 + 8990);
	});
});

describe("importSpreadsheet: the rates of the workbook", () => {
	it("freezes the workbook's tax and commission, not the clinic's current ones", async () => {
		await createPartner(app.repos, context, {
			name: "parceira a",
			commissionRateBps: 1000,
		});
		const result = await importing((data) => {
			data.taxRate = 0.05;
		});
		const march = await listEntries(app.repos, context, { month: "2026-03" });
		expect(march.entries[1]).toMatchObject({
			partnerName: "parceira a",
			taxRateBps: 500,
			commissionRateBps: 4000,
		});
		const receipts = await listReceipts(app.repos, context, { month: "2026-03" });
		expect(receipts.receipts[0]?.terms).toMatchObject({
			hasInvoice: true,
			taxRateBps: 500,
			commissionRateBps: 4000,
		});
		expect(receipts.receipts[0]?.breakdown).toMatchObject({
			taxCents: 1050,
			commissionCents: 8400,
		});
		// The clinic keeps its own settings and its partner keeps its rate.
		expect(context.clinic.taxRateBps).toBe(600);
		const partners = await listPartners(app.repos, context);
		expect(partners.map((partner) => partner.commissionRateBps).sort()).toEqual([
			1000, 3000,
		]);
		expect(result.warnings.map(formatRowNote)[0]).toMatch(
			/^A alíquota da planilha \(5%\) é diferente da configurada na clínica \(6%\)/,
		);
	});
});

describe("importSpreadsheet: all or nothing", () => {
	it("writes nothing on a dry run and says what it would create", async () => {
		const result = await importing(() => {}, { dryRun: true });
		expect(result.status).toBe("validated");
		expect(result.created).toMatchObject({
			appointments: 3,
			contracts: 1,
			patients: 3,
		});
		expect(await recordCounts(context)).toEqual(NOTHING);
	});

	it("reports a bad row by sheet and row and writes nothing", async () => {
		const result = await importing((data) => {
			nth(data.receipts, 2).amount = 12.345;
		});
		expect(result.status).toBe("rejected");
		expect(result.issues.map(formatRowNote)).toEqual([
			"Recebimentos, linha 6: valor inválido (esperado reais com até duas casas)",
		]);
		expect(await recordCounts(context)).toEqual(NOTHING);
	});

	it("rolls everything back when a use case refuses one row", async () => {
		const result = await importing((data) => {
			// Readable, but longer than a fixed cost's description may be.
			nth(data.costs, 1).description = "Custo ".repeat(40);
			nth(data.followUps, 1).due = "2040-01-10";
		});
		expect(result.status).toBe("rejected");
		expect(result.created).toBeNull();
		expect(result.issues.map(formatRowNote)).toEqual([
			"Retornos, linha 5: A data deve ficar entre 01/01/2000 e 15/03/2032.",
			"Custos Fixos, linha 6: A descrição deve ter no máximo 120 caracteres.",
		]);
		expect(await recordCounts(context)).toEqual(NOTHING);
	});

	it("refuses a patient name the clinic has twice", async () => {
		await createPatient(app.repos, context, { name: "Outra Paciente" });
		await createPatient(app.repos, context, {
			name: "outra paciente",
			allowDuplicate: true,
		});
		const result = await importing();
		expect(result.issues.map(formatRowNote)).toEqual([
			"Atendimentos, linha 7: a clínica já tem mais de um paciente com esse nome: não dá para saber qual é",
		]);
		expect((await recordCounts(context)).entries).toBe(0);
	});
});

describe("importSpreadsheet: running it again", () => {
	it("refuses a clinic that already has entries", async () => {
		await importing();
		const again = await importing();
		expect(again.status).toBe("rejected");
		expect(again.issues).toMatchObject([
			{ sheet: null, row: null, code: "existing_entries" },
		]);
		expect(await recordCounts(context)).toEqual(IMPORTED);
	});

	it("never duplicates when asked to import over existing entries", async () => {
		await importing();
		const again = await importing(() => {}, { allowExistingEntries: true });
		expect(again.status).toBe("imported");
		expect(again.created).toMatchObject({
			patients: 0,
			appointments: 0,
			contracts: 0,
			receipts: 0,
			followUps: 0,
			recurringExpenses: 0,
			expenses: 0,
		});
		expect(await recordCounts(context)).toEqual(IMPORTED);
	});

	it("reuses what the clinic already has and adds the rest", async () => {
		const { patient } = (await createPatient(app.repos, context, {
			name: "PACIENTE TESTE",
		})) as { patient: { id: string } };
		await createEntry(app.repos, context, {
			kind: "appointment",
			date: "2027-01-05",
			patientId: patient.id,
			amountCents: 10_000,
			hasInvoice: false,
		});
		const result = await importing(() => {}, { allowExistingEntries: true });
		expect(result.status).toBe("imported");
		expect(result.created).toMatchObject({ patients: 2, appointments: 3 });
		const march = await listEntries(app.repos, context, { month: "2026-03" });
		expect(march.entries.every((entry) => entry.patientId === patient.id)).toBe(true);
	});
});

describe("importSpreadsheet: clinics stay apart", () => {
	it("imports into one clinic without touching the other", async () => {
		await importing();
		expect(await recordCounts(other)).toEqual(NOTHING);
	});

	it("imports the same workbook into two clinics as separate records", async () => {
		await importing();
		const second = await importing(() => {}, {}, other);
		expect(second.status).toBe("imported");
		expect(await recordCounts(other)).toEqual(IMPORTED);
		expect(await recordCounts(context)).toEqual(IMPORTED);
		const [mine, theirs] = await Promise.all(
			[context, other].map((clinic) =>
				listEntries(app.repos, clinic, { month: "2026-03" }),
			),
		);
		const myIds = new Set(mine?.entries.map((entry) => entry.id));
		expect(theirs?.entries.some((entry) => myIds.has(entry.id))).toBe(false);
	});
});

describe("importReportLines", () => {
	it("prints counts, sheets and rows, and nothing a row holds", async () => {
		const result = await importing((data) => {
			nth(data.appointments, 0).invoice = null;
		});
		const text = importReportLines(result).join("\n");
		expect(text).toContain("  Atendimentos: 3 atendimentos e 1 contrato");
		expect(text).toContain("  3 pacientes, 1 pagador");
		expect(text).toContain("Avisos (3):");
		expect(text).toMatch(/Importação concluída\.$/);
		expect(text).not.toMatch(/Paciente|Prefeitura|Parceira|Aluguel|210|333/);
	});

	it("says nothing was written when it is refused or simulated", async () => {
		const refused = await importing((data) => {
			nth(data.appointments, 0).amount = null;
		});
		expect(importReportLines(refused).slice(-3)).toEqual([
			"Problemas (1):",
			"  Atendimentos, linha 4: sem valor do serviço",
			"Importação recusada: nada foi gravado.",
		]);
		const simulated = await importing(() => {}, { dryRun: true });
		expect(importReportLines(simulated)).toContain("Seria criado na clínica:");
		expect(importReportLines(simulated).at(-1)).toBe(
			"Simulação concluída: nada foi gravado.",
		);
	});
});

describe("importSpreadsheet: the workbook changed between two runs", () => {
	const again = { allowExistingEntries: true };
	const inserted = (data: ExampleData) => {
		data.appointments.unshift({
			id: "paciente-inserido-001",
			date: "2026-03-02",
			name: "Paciente Inserido",
			procedure: "Consulta",
			partner: null,
			amount: 80,
			invoice: "Não",
			material: null,
			notes: null,
		});
		data.receipts.unshift({
			date: "2026-03-02",
			appointmentId: "paciente-inserido-001",
			amount: 80,
			method: "Pix",
		});
	};

	it("refuses a rerun with a row inserted above the imported ones", async () => {
		await importing();
		const result = await importing(inserted, again);
		expect(result.status).toBe("rejected");
		const issues = result.issues.map(formatRowNote);
		// Every shifted row is another row now; none may be written over.
		expect(
			issues.filter((issue) => issue.startsWith("Atendimentos, linha")),
		).toHaveLength(4);
		expect(issues[0]).toMatch(
			/^Atendimentos, linha 4: esta linha não é mais a linha importada/,
		);
		expect(await recordCounts(context)).toEqual(IMPORTED);
	});

	it("leaves every receipt on the entry it was imported on", async () => {
		await importing();
		const before = await listReceipts(app.repos, context, { month: "2026-03" });
		await importing(inserted, again);
		const after = await listReceipts(app.repos, context, { month: "2026-03" });
		expect(after).toEqual(before);
	});

	it("accepts a rerun with a new row at the end", async () => {
		await importing();
		const result = await importing((data) => {
			data.appointments.push({
				id: "paciente-do-fim-001",
				date: "2026-05-20",
				name: "Paciente do Fim",
				procedure: "Consulta",
				partner: null,
				amount: 90,
				invoice: "Não",
				material: null,
				notes: null,
			});
		}, again);
		expect(result.status).toBe("imported");
		expect(result.created).toMatchObject({ patients: 1, appointments: 1, receipts: 0 });
	});

	it("refuses a rerun when a follow-up row now belongs to someone else", async () => {
		await importing();
		const result = await importing((data) => {
			nth(data.followUps, 0).appointmentId = "outra-paciente-001";
		}, again);
		expect(result.status).toBe("rejected");
		expect(result.issues.map(formatRowNote)).toEqual([
			expect.stringMatching(
				/^Retornos, linha 4: esta linha não é mais a linha importada/,
			),
		]);
	});

	it("accepts a rerun after one month of a typed-only cost was deleted", async () => {
		const twoMonths = (data: ExampleData) => {
			nth(data.costs, 1).typed = { 6: 89.9, 7: 89.9 };
		};
		await importing(twoMonths);
		const june = await listExpenses(app.repos, context, { month: "2026-06" });
		const internet = june.expenses.find(
			(expense) => expense.description === "Internet",
		);
		if (!internet) throw new Error("no imported expense");
		await deleteExpense(app.repos, context, { id: internet.id });

		const result = await importing(twoMonths, again);

		expect(result.status).toBe("imported");
		expect(result.created).toMatchObject({ expenses: 0, recurringExpenses: 0 });
	});

	it("refuses a rerun when a fixed cost row is another cost", async () => {
		await importing();
		const result = await importing((data) => {
			nth(data.costs, 0).description = "Energia";
		}, again);
		expect(result.status).toBe("rejected");
		expect(result.issues.map(formatRowNote)).toEqual([
			expect.stringMatching(
				/^Custos Fixos, linha 5: esta linha não é mais a linha importada/,
			),
		]);
	});
});
