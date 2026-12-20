import type { IsoDate } from "../dates.ts";
import type { Cents } from "../money.ts";
import { searchKey } from "../text.ts";
import {
	CellProblem,
	cellAt,
	centsIn,
	dataRows,
	dateIn,
	type GridCell,
	type RowNote,
	readTableRows,
	required,
	type SheetGrid,
	type TableLayout,
	textIn,
	typedCell,
} from "./grid.ts";
import { isNoPartner } from "./parameters.ts";

/* The "Atendimentos" sheet, one row per appointment. Computed columns are ignored. */

export const APPOINTMENTS_SHEET = "Atendimentos";
/** The date and the two amounts: text there gets a warning (`warnTextCells`). */
export const APPOINTMENT_NUMBER_CELLS = { headerRow: 3, columns: ["B", "F", "K"] };

const LAYOUT: TableLayout = {
	headerRow: 3,
	headers: {
		A: "ID do Atendimento",
		B: "Data",
		C: "Paciente",
		D: "Procedimento",
		E: "Parceiro",
		F: "Valor do Serviço",
		G: "Nota Fiscal",
		K: "Material a Repassar",
		Q: "Observações",
	},
	typedColumns: ["B", "C", "D", "E", "F", "G", "K", "Q"],
};

export interface AppointmentRow {
	row: number;
	/** The visible id receipts and follow-ups point at; computed by the sheet. */
	sheetId: string | null;
	date: IsoDate;
	/** Patient or, on a contract row, who pays. */
	name: string;
	procedure: string | null;
	partner: string | null;
	/** Null: the row has no amount (a visit that was not charged). */
	amountCents: Cents | null;
	hasInvoice: boolean;
	/** The invoice cell was empty; the sheet computed it as "Não". */
	invoiceBlank: boolean;
	materialCents: Cents;
	notes: string | null;
}

/**
 * "Sim" / "Não" of a cell; null when blank, refused when it is anything else.
 *
 * Example: `yesNoIn({ value: "Sim", formula: false })` → `true`.
 */
export function yesNoIn(cell: GridCell): boolean | null {
	const answer = searchKey(textIn(cell) ?? "");
	if (answer === "") return null;
	if (answer === "sim") return true;
	if (answer === "nao") return false;
	throw new CellProblem('nota fiscal inválida (esperado "Sim" ou "Não")');
}

function appointmentAt(
	sheet: SheetGrid,
	row: number,
	date1904: boolean,
): AppointmentRow {
	const typed = (column: string) => typedCell(cellAt(sheet, row, column));
	const invoice = yesNoIn(typed("G"));
	const partner = textIn(typed("E"));
	return {
		row,
		sheetId: textIn(cellAt(sheet, row, "A")),
		date: required(dateIn(typed("B"), date1904), "sem data"),
		name: required(textIn(typed("C")), "sem paciente"),
		procedure: textIn(typed("D")),
		partner: isNoPartner(partner) ? null : partner,
		amountCents: centsIn(typed("F")),
		hasInvoice: invoice ?? false,
		invoiceBlank: invoice === null,
		materialCents: centsIn(typed("K")) ?? 0,
		notes: textIn(typed("Q")),
	};
}

/** What was read of the appointments sheet. */
export interface AppointmentSheet {
	rows: AppointmentRow[];
	/**
	 * Visible ids of rows that could not be read. They are refused on their
	 * own; knowing the id keeps their receipts and follow-ups from being
	 * reported as pointing nowhere.
	 */
	unreadableIds: string[];
	/** False when the sheet is missing or its header moved: nothing can link to it. */
	readable: boolean;
}

function visibleIds(sheet: SheetGrid): string[] {
	return dataRows(sheet, LAYOUT.headerRow).flatMap((row) => {
		const id = cellAt(sheet, row, "A").value;
		return typeof id === "string" && id.trim() !== "" ? [id.trim()] : [];
	});
}

/**
 * Every filled row of the appointments sheet. Rows that cannot be read go to
 * `issues` by row number and are left out.
 *
 * Example: `readAppointmentSheet(sheet, false, issues).rows`.
 */
export function readAppointmentSheet(
	sheet: SheetGrid | null,
	date1904: boolean,
	issues: RowNote[],
): AppointmentSheet {
	if (!sheet) return { rows: [], unreadableIds: [], readable: false };
	const before = issues.length;
	const rows = readTableRows(sheet, LAYOUT, issues, (row) =>
		appointmentAt(sheet, row, date1904),
	);
	const headerMoved = issues
		.slice(before)
		.some((issue) => issue.row === LAYOUT.headerRow);
	const read = new Set(rows.map((row) => row.sheetId));
	return {
		rows,
		unreadableIds: visibleIds(sheet).filter((id) => !read.has(id)),
		readable: !headerMoved,
	};
}
