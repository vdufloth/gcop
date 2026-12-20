import { type IsoDate, monthOf, yearOf } from "../dates.ts";
import { searchKey } from "../text.ts";
import {
	APPOINTMENTS_SHEET,
	type AppointmentRow,
	type AppointmentSheet,
} from "./appointment-rows.ts";
import { CellProblem, type RowNote, readingRow } from "./grid.ts";
import type { SheetParameters, SheetPartner } from "./parameters.ts";
import type {
	PlannedEntry,
	PlannedPerson,
	SkippedAppointment,
	SpreadsheetImportOptions,
} from "./plan.ts";

/* Appointment rows → entries, patients, payers and the procedures they use. */

/** What a receipt or follow-up finds when it looks an appointment up by its visible id. */
export interface LinkedAppointment {
	row: number;
	date: IsoDate;
	personKey: string;
	contract: boolean;
	/**
	 * "planned": becomes an entry; "skipped": left out for having no amount;
	 * "refused": has an issue of its own (the workbook is refused anyway).
	 */
	state: "planned" | "skipped" | "refused";
}

/** Everything planning the appointments sheet produces; later sheets link to it. */
export interface EntryPlanning {
	entries: PlannedEntry[];
	patients: Map<string, PlannedPerson>;
	payers: Map<string, PlannedPerson>;
	/** Procedure names in use, by key. */
	procedures: Map<string, string>;
	skipped: SkippedAppointment[];
	/** By visible id. */
	appointments: Map<string, LinkedAppointment>;
}

interface Notes {
	issues: RowNote[];
	warnings: RowNote[];
}

export const WITHOUT_AMOUNT = "sem valor";

/**
 * Registers a name once per `searchKey` and answers the key.
 *
 * Example: `rememberPerson(patients, "Paciente Teste", "Atendimentos", 4)` → `"paciente teste"`.
 */
export function rememberPerson(
	people: Map<string, PlannedPerson>,
	name: string,
	sheet: string,
	row: number,
): string {
	const key = searchKey(name);
	if (key === "") throw new CellProblem("nome sem letras nem números");
	if (!people.has(key)) people.set(key, { key, name, sheet, row });
	return key;
}

function partnerOf(
	row: AppointmentRow,
	parameters: SheetParameters,
): SheetPartner | null {
	if (row.partner === null) return null;
	const wanted = searchKey(row.partner);
	const partner = parameters.partners.find((known) => searchKey(known.name) === wanted);
	if (!partner) throw new CellProblem("parceiro não está na aba Parâmetros");
	return partner;
}

function assertAmounts(row: AppointmentRow, amountCents: number): void {
	if (amountCents <= 0)
		throw new CellProblem("valor do serviço deve ser maior que zero");
	if (row.materialCents < 0) throw new CellProblem("material a repassar negativo");
	if (row.materialCents > amountCents) {
		throw new CellProblem("material a repassar maior que o valor do serviço");
	}
}

function entryOf(
	row: AppointmentRow,
	amountCents: number,
	link: { personKey: string; contract: boolean },
	partner: SheetPartner | null,
): PlannedEntry {
	return {
		row: row.row,
		kind: link.contract ? "contract" : "appointment",
		date: row.date,
		personKey: link.personKey,
		procedure: link.contract ? null : row.procedure,
		description: link.contract ? row.procedure : null,
		partner: partner?.name ?? null,
		commissionRateBps: partner?.commissionRateBps ?? 0,
		amountCents,
		hasInvoice: row.hasInvoice,
		materialCents: row.materialCents,
		notes: row.notes,
	};
}

interface RowPlanner {
	parameters: SheetParameters;
	options: SpreadsheetImportOptions;
	contractKey: string | null;
	planning: EntryPlanning;
	notes: Notes;
}

/** Leaves a row without amount out, or refuses it when the caller did not ask for that. */
function withoutAmount(
	planner: RowPlanner,
	row: AppointmentRow,
	contract: boolean,
): "skipped" | "refused" {
	const note: RowNote = {
		sheet: APPOINTMENTS_SHEET,
		row: row.row,
		message: `${WITHOUT_AMOUNT} do serviço`,
		code: "without_amount",
	};
	if (!planner.options.skipWithoutAmount) {
		planner.notes.issues.push(note);
		return "refused";
	}
	planner.notes.warnings.push({
		...note,
		message: `${WITHOUT_AMOUNT} do serviço: não vira lançamento (o ${contract ? "pagador" : "paciente"} é cadastrado)`,
	});
	planner.planning.skipped.push({ row: row.row, month: monthOf(row.date) });
	return "skipped";
}

function warnBlankInvoice(planner: RowPlanner, row: AppointmentRow): void {
	if (!row.invoiceBlank) return;
	planner.notes.warnings.push({
		sheet: APPOINTMENTS_SHEET,
		row: row.row,
		message: 'nota fiscal vazia: importado como "Não", que é como a planilha calculou',
	});
}

/** Plans one row and answers what receipts and follow-ups will find under its id. */
function planRow(planner: RowPlanner, row: AppointmentRow): LinkedAppointment {
	const { planning, parameters } = planner;
	if (yearOf(row.date) !== parameters.year) {
		throw new CellProblem(`data fora de ${parameters.year}`);
	}
	const contract =
		row.procedure !== null && searchKey(row.procedure) === planner.contractKey;
	const people = contract ? planning.payers : planning.patients;
	const personKey = rememberPerson(people, row.name, APPOINTMENTS_SHEET, row.row);
	const link = { row: row.row, date: row.date, personKey, contract };
	const partner = partnerOf(row, parameters);
	if (row.amountCents === null) {
		return { ...link, state: withoutAmount(planner, row, contract) };
	}
	assertAmounts(row, row.amountCents);
	if (!contract && row.procedure !== null) {
		planning.procedures.set(searchKey(row.procedure), row.procedure);
	}
	warnBlankInvoice(planner, row);
	planning.entries.push(entryOf(row, row.amountCents, link, partner));
	return { ...link, state: "planned" };
}

/** Files a row under its visible id; two rows with one id cannot be linked to. */
function fileUnderId(
	planner: RowPlanner,
	row: AppointmentRow,
	linked: LinkedAppointment,
): void {
	if (row.sheetId === null) return;
	if (planner.planning.appointments.has(row.sheetId)) {
		planner.notes.issues.push({
			sheet: APPOINTMENTS_SHEET,
			row: row.row,
			message: "ID do atendimento repetido em outra linha",
		});
		return;
	}
	planner.planning.appointments.set(row.sheetId, linked);
}

function assertContractFound(planner: RowPlanner): void {
	if (planner.contractKey === null || planner.planning.payers.size > 0) return;
	planner.notes.issues.push({
		sheet: APPOINTMENTS_SHEET,
		row: null,
		message: "nenhuma linha tem o procedimento informado como contrato",
	});
}

/**
 * Plans the entries of the appointments sheet. A row whose procedure is
 * `options.contractProcedure` becomes a contract of a payer; every other row,
 * an appointment of a patient.
 *
 * Example: `planEntries(sheet, parameters, options, { issues, warnings })`.
 */
export function planEntries(
	sheet: AppointmentSheet,
	parameters: SheetParameters,
	options: SpreadsheetImportOptions,
	notes: Notes,
): EntryPlanning {
	const planning: EntryPlanning = {
		entries: [],
		patients: new Map(),
		payers: new Map(),
		procedures: new Map(),
		skipped: [],
		appointments: new Map(),
	};
	const contractKey = options.contractProcedure
		? searchKey(options.contractProcedure)
		: null;
	const planner: RowPlanner = { parameters, options, contractKey, planning, notes };
	for (const id of sheet.unreadableIds) planning.appointments.set(id, REFUSED);
	for (const row of sheet.rows) {
		const linked = readingRow(notes.issues, APPOINTMENTS_SHEET, row.row, () =>
			planRow(planner, row),
		);
		fileUnderId(planner, row, linked ?? { ...REFUSED, row: row.row });
	}
	if (sheet.readable) assertContractFound(planner);
	return planning;
}

/** What an id of a row with an issue of its own answers. */
const REFUSED: LinkedAppointment = {
	row: 0,
	date: "2000-01-01",
	personKey: "",
	contract: false,
	state: "refused",
};
