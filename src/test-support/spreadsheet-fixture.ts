import type { IsoDate } from "../core/domain/dates.ts";
import {
	columnIndex,
	type GridCell,
	type SpreadsheetGrids,
} from "../core/domain/spreadsheet/grid.ts";
import { exampleSheets } from "./spreadsheet-fixture-sheets.ts";

/*
 * An invented workbook laid out like the 2026 spreadsheet, built in code: no
 * real file, name or amount. Tests change the data (`exampleData()`) and
 * render it (`exampleWorkbook(data)`).
 *
 * The computed sheets (summary, panel, totals) are filled the way the
 * spreadsheet's formulas compute them: plain floating point, nothing rounded.
 * That makes them an independent answer for the parity check.
 */

export const CONTRACT_PROCEDURE = "Contrato Exemplo";

export interface ExampleAppointment {
	id: string;
	date: IsoDate;
	name: string;
	procedure: string | null;
	partner: string | null;
	amount: number | null;
	invoice: string | null;
	material: number | null;
	notes: string | null;
	/** Write the date as "DD/MM/AAAA" text instead of an Excel serial. */
	dateAsText?: boolean;
}

export interface ExampleReceipt {
	date: IsoDate;
	appointmentId: string;
	amount: number | null;
	method: string | null;
}

export interface ExampleFollowUp {
	appointmentId: string | null;
	/** A patient typed over the sheet's lookup. */
	typedPatient: string | null;
	due: IsoDate | null;
	status: string | null;
}

export interface ExampleCost {
	description: string;
	category: string | null;
	standard: number | null;
	/** Month number (1–12) → amount typed for it. */
	typed: Record<number, number>;
}

export interface ExampleData {
	year: number;
	taxRate: number;
	alertDays: number;
	partners: { name: string; rate: number }[];
	paymentMethods: string[];
	procedures: string[];
	appointments: ExampleAppointment[];
	receipts: ExampleReceipt[];
	followUps: ExampleFollowUp[];
	costs: ExampleCost[];
	/** The day the workbook was last computed ("today" of its formulas). */
	computedOn: IsoDate;
	/** The month and partner left selected on the partner report sheet. */
	reportSelection: { month: number; partner: string };
}

function appointment(
	id: string,
	date: IsoDate,
	name: string,
	rest: Partial<ExampleAppointment>,
): ExampleAppointment {
	return {
		id,
		date,
		name,
		procedure: "Consulta",
		partner: null,
		amount: null,
		invoice: "Não",
		material: null,
		notes: null,
		...rest,
	};
}

/**
 * The invented year: two patients (one typed two ways), a contract with a
 * payer, a partial payment, a receipt whose tax does not round evenly, four
 * follow-ups and two fixed costs.
 */
export function exampleData(): ExampleData {
	return {
		year: 2026,
		taxRate: 0.06,
		alertDays: 15,
		partners: [
			{ name: "Parceira A", rate: 0.4 },
			{ name: "Parceira B", rate: 0.3 },
		],
		paymentMethods: ["Dinheiro", "Pix"],
		procedures: ["Consulta", "Restauração", CONTRACT_PROCEDURE],
		appointments: [
			appointment("paciente-teste-001", "2026-03-10", "Paciente Teste", {
				partner: "Parceira A",
				amount: 210,
				invoice: "Sim",
				material: 10,
				notes: "Observação inventada",
			}),
			appointment("paciente-teste-002", "2026-03-20", " PACIENTE  TÉSTE ", {
				procedure: "Restauração",
				partner: "Sem parceiro",
				amount: 333.33,
			}),
			appointment("prefeitura-exemplo-001", "2026-04-05", "Prefeitura Exemplo", {
				procedure: CONTRACT_PROCEDURE,
				amount: 1000.1,
				invoice: "Sim",
			}),
			appointment("outra-paciente-001", "2026-04-15", "Outra Paciente", {
				partner: "Parceira B",
				amount: 170,
				invoice: "Sim",
				dateAsText: true,
			}),
		],
		receipts: [
			{
				date: "2026-03-10",
				appointmentId: "paciente-teste-001",
				amount: 210,
				method: "Pix",
			},
			{
				date: "2026-04-02",
				appointmentId: "paciente-teste-002",
				amount: 333.33,
				method: "Dinheiro",
			},
			{
				date: "2026-04-30",
				appointmentId: "prefeitura-exemplo-001",
				amount: 1000.1,
				method: "Transferência",
			},
			{
				date: "2026-05-02",
				appointmentId: "outra-paciente-001",
				amount: 60,
				method: null,
			},
		],
		followUps: [
			{
				appointmentId: "paciente-teste-001",
				typedPatient: null,
				due: "2026-09-10",
				status: "Compareceu",
			},
			{
				appointmentId: "outra-paciente-001",
				typedPatient: null,
				due: "2027-01-10",
				status: "Agendado",
			},
			{
				appointmentId: "outra-paciente-001",
				typedPatient: null,
				due: "2026-12-01",
				status: "Não Agendado",
			},
			{
				appointmentId: "paciente-novo-001",
				typedPatient: "Paciente Novo",
				due: null,
				status: "Desistiu",
			},
		],
		costs: [
			{
				description: "Aluguel",
				category: "Estrutura",
				standard: 1000,
				typed: { 3: 1200 },
			},
			{
				description: "Internet",
				category: null,
				standard: null,
				typed: { 6: 89.9 },
			},
		],
		computedOn: "2026-12-10",
		reportSelection: { month: 3, partner: "Parceira A" },
	};
}

/**
 * The invented workbook as the grids the import reads.
 *
 * Example: `const data = exampleData(); data.receipts.pop(); exampleWorkbook(data)`.
 */
export function exampleWorkbook(data: ExampleData = exampleData()): SpreadsheetGrids {
	return { date1904: false, sheets: exampleSheets(data) };
}

/**
 * The item at `index`, for tests that edit the example data; throws when the
 * list is shorter than the test assumes.
 *
 * Example: `nth(data.receipts, 0).amount = null`.
 */
export function nth<Item>(items: readonly Item[], index: number): Item {
	const item = items[index];
	if (item === undefined) {
		throw new RangeError(`No item at index ${index}; the list has ${items.length}`);
	}
	return item;
}

/**
 * Overwrites one cell of a rendered workbook.
 *
 * Example: `putCell(grids, "Resumo Mensal", "B6", { value: null, formula: true })`.
 */
export function putCell(
	grids: SpreadsheetGrids,
	sheetName: string,
	address: string,
	cell: GridCell,
): void {
	const sheet = grids.sheets.find((each) => each.name === sheetName);
	const [, letters, digits] = /^([A-Z]+)(\d+)$/.exec(address) ?? [];
	const row = sheet?.rows[Number(digits) - 1];
	if (!row || !letters) {
		throw new RangeError(`No cell ${address} on sheet "${sheetName}" of the example`);
	}
	row[columnIndex(letters)] = cell;
}
