import { searchKey } from "../text.ts";
import { APPOINTMENTS_SHEET } from "./appointment-rows.ts";
import { FOLLOW_UPS_SHEET, type FollowUpRow } from "./follow-up-rows.ts";
import { CellProblem, type RowNote, readingRow } from "./grid.ts";
import type {
	PlannedFollowUp,
	PlannedReceipt,
	SpreadsheetImportOptions,
} from "./plan.ts";
import {
	type EntryPlanning,
	type LinkedAppointment,
	rememberPerson,
	WITHOUT_AMOUNT,
} from "./plan-entries.ts";
import { RECEIPTS_SHEET, type ReceiptRow } from "./receipt-rows.ts";

/* Receipt and follow-up rows → records linked to the planned appointments. */

interface Notes {
	issues: RowNote[];
	warnings: RowNote[];
}

function appointmentOf(planning: EntryPlanning, sheetId: string): LinkedAppointment {
	const appointment = planning.appointments.get(sheetId);
	if (!appointment) {
		throw new CellProblem("ID do atendimento não encontrado na aba Atendimentos");
	}
	return appointment;
}

/** A receipt line without amount: left out when asked, refused otherwise. */
function receiptWithoutAmount(
	row: ReceiptRow,
	options: SpreadsheetImportOptions,
	notes: Notes,
): null {
	const note: RowNote = {
		sheet: RECEIPTS_SHEET,
		row: row.row,
		message: `${WITHOUT_AMOUNT} recebido`,
		code: "without_amount",
	};
	if (options.skipWithoutAmount) {
		notes.warnings.push({ ...note, message: `${note.message}: linha deixada de fora` });
	} else {
		notes.issues.push(note);
	}
	return null;
}

function planReceipt(
	row: ReceiptRow,
	planning: EntryPlanning,
	options: SpreadsheetImportOptions,
	notes: Notes,
): PlannedReceipt | null {
	const appointment = appointmentOf(planning, row.appointmentId);
	if (row.amountCents === null) return receiptWithoutAmount(row, options, notes);
	if (row.amountCents <= 0)
		throw new CellProblem("valor recebido deve ser maior que zero");
	if (appointment.state === "skipped") {
		throw new CellProblem("recebimento de um atendimento sem valor do serviço");
	}
	// The appointment's own issue already refuses the workbook.
	if (appointment.state === "refused") return null;
	if (row.date < appointment.date) {
		notes.warnings.push({
			sheet: RECEIPTS_SHEET,
			row: row.row,
			message: `recebimento com data anterior à do atendimento (${APPOINTMENTS_SHEET}, linha ${appointment.row}): importado assim, confira as duas datas`,
		});
	}
	return {
		row: row.row,
		entryRow: appointment.row,
		date: row.date,
		amountCents: row.amountCents,
		paymentMethod: row.paymentMethod,
		notes: row.notes,
	};
}

export interface ReceiptPlanning {
	receipts: PlannedReceipt[];
	/** Lines left out for having no amount. */
	skipped: number;
	/** Payment method names in use, by key. */
	paymentMethods: Map<string, string>;
}

/**
 * Links every receipt row to the appointment its visible id names.
 *
 * Example: `planReceipts(rows, planning, options, { issues, warnings })`.
 */
export function planReceipts(
	rows: readonly ReceiptRow[],
	planning: EntryPlanning,
	options: SpreadsheetImportOptions,
	notes: Notes,
): ReceiptPlanning {
	const planned: ReceiptPlanning = {
		receipts: [],
		skipped: 0,
		paymentMethods: new Map(),
	};
	for (const row of rows) {
		const receipt = readingRow(notes.issues, RECEIPTS_SHEET, row.row, () =>
			planReceipt(row, planning, options, notes),
		);
		if (!receipt) {
			if (row.amountCents === null && options.skipWithoutAmount) planned.skipped += 1;
			continue;
		}
		planned.receipts.push(receipt);
		if (receipt.paymentMethod !== null) {
			planned.paymentMethods.set(
				searchKey(receipt.paymentMethod),
				receipt.paymentMethod,
			);
		}
	}
	return planned;
}

type FollowUpLink = Pick<PlannedFollowUp, "patientKey" | "entryRow">;

/** The follow-up stays with the patient typed on the row; says why in a warning. */
function patientOnly(
	row: FollowUpRow,
	typedPatient: string,
	planning: EntryPlanning,
	notes: Notes,
	reason: string,
): FollowUpLink {
	const known = planning.patients.has(searchKey(typedPatient));
	const patientKey = rememberPerson(
		planning.patients,
		typedPatient,
		FOLLOW_UPS_SHEET,
		row.row,
	);
	const registered = known
		? ""
		: ", que não está na aba Atendimentos e será cadastrado";
	notes.warnings.push({
		sheet: FOLLOW_UPS_SHEET,
		row: row.row,
		message: `${reason}: o retorno fica só com o paciente digitado na linha${registered}`,
	});
	return { patientKey, entryRow: null };
}

/** Who a follow-up without a usable appointment is for. */
function linkWithoutAppointment(
	row: FollowUpRow,
	planning: EntryPlanning,
	notes: Notes,
): FollowUpLink {
	if (row.typedPatient === null) {
		throw new CellProblem(
			row.appointmentId === null
				? "sem ID do atendimento e sem paciente"
				: "ID do atendimento não encontrado na aba Atendimentos",
		);
	}
	const reason =
		row.appointmentId === null
			? "sem ID do atendimento"
			: "ID do atendimento não encontrado na aba Atendimentos";
	return patientOnly(row, row.typedPatient, planning, notes, reason);
}

function linkToAppointment(
	row: FollowUpRow,
	appointment: LinkedAppointment,
	planning: EntryPlanning,
	notes: Notes,
): FollowUpLink | null {
	// The appointment's own issue already refuses the workbook.
	if (appointment.state === "refused") return null;
	const typedKey = row.typedPatient === null ? null : searchKey(row.typedPatient);
	if (
		typedKey !== null &&
		(appointment.contract || typedKey !== appointment.personKey)
	) {
		const reason = "o paciente digitado não é o do atendimento do ID";
		return patientOnly(row, row.typedPatient as string, planning, notes, reason);
	}
	if (appointment.contract) {
		throw new CellProblem("o ID é de um contrato, que não tem retorno");
	}
	return {
		patientKey: appointment.personKey,
		// An appointment left out for having no amount has no entry to point at.
		entryRow: appointment.state === "planned" ? appointment.row : null,
	};
}

function planFollowUp(
	row: FollowUpRow,
	planning: EntryPlanning,
	notes: Notes,
): PlannedFollowUp | null {
	const appointment =
		row.appointmentId === null
			? undefined
			: planning.appointments.get(row.appointmentId);
	const link = appointment
		? linkToAppointment(row, appointment, planning, notes)
		: linkWithoutAppointment(row, planning, notes);
	return link && { row: row.row, ...link, dueDate: row.dueDate, status: row.status };
}

/**
 * Links every follow-up row to a patient and, when the row's id names an
 * appointment of that same patient that became an entry, to that entry. A
 * patient typed over the sheet's lookup wins over the id: it is what the
 * person filling the sheet was looking at.
 *
 * Example: `planFollowUps(rows, planning, { issues, warnings })`.
 */
export function planFollowUps(
	rows: readonly FollowUpRow[],
	planning: EntryPlanning,
	notes: Notes,
): PlannedFollowUp[] {
	const followUps: PlannedFollowUp[] = [];
	for (const row of rows) {
		const followUp = readingRow(notes.issues, FOLLOW_UPS_SHEET, row.row, () =>
			planFollowUp(row, planning, notes),
		);
		if (followUp) followUps.push(followUp);
	}
	return followUps;
}
