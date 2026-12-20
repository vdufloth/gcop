import { addDays, type IsoDate } from "../dates.ts";
import { type FollowUpStatus, isOpen } from "../follow-up.ts";
import { searchKey } from "../text.ts";
import {
	CellProblem,
	cellAt,
	dateIn,
	expectHeaders,
	type GridCell,
	numberIn,
	type RowNote,
	readingRow,
	readTableRows,
	type SheetGrid,
	type TableLayout,
	textIn,
	typedCell,
} from "./grid.ts";

/* The "Retornos" sheet: one row per planned return, and the panel of counts. */

export const FOLLOW_UPS_SHEET = "Retornos";
/** The due date: text there gets a warning (`warnTextCells`). */
export const FOLLOW_UP_NUMBER_CELLS = { headerRow: 3, columns: ["F"] };

const LAYOUT: TableLayout = {
	headerRow: 3,
	headers: {
		A: "ID do Atendimento",
		B: "Paciente",
		F: "Retorno Previsto",
		G: "Status",
		H: "Dias Restantes",
	},
	typedColumns: ["A", "B", "F", "G"],
};
/** The panel sits beside the table: its titles on the header row, the counts below. */
const PANEL_HEADERS = {
	J: "Atrasados",
	K: "Não Agendados",
	L: "Agendados",
	M: "Compareceram",
	N: "Desistiram",
};
const PANEL_ROW = LAYOUT.headerRow + 1;

const STATUS_BY_LABEL: Record<string, FollowUpStatus> = {
	"nao agendado": "unscheduled",
	agendado: "scheduled",
	compareceu: "attended",
	desistiu: "dropped",
};

export interface FollowUpRow {
	row: number;
	/** The visible id of the appointment it came from, when the row has one. */
	appointmentId: string | null;
	/** The patient typed over the sheet's lookup; null when the lookup was left. */
	typedPatient: string | null;
	dueDate: IsoDate | null;
	status: FollowUpStatus;
	/**
	 * The day the sheet's "dias restantes" was computed on (due date minus days
	 * left); null on rows that show no count.
	 */
	computedOn: IsoDate | null;
}

/**
 * The status of a cell; an empty one is "Não agendado", as in the sheet's lists.
 *
 * Example: `statusIn({ value: "Compareceu", formula: false })` → `"attended"`.
 */
export function statusIn(cell: GridCell): FollowUpStatus {
	const label = searchKey(textIn(cell) ?? "");
	if (label === "") return "unscheduled";
	const status = STATUS_BY_LABEL[label];
	if (!status) {
		throw new CellProblem(
			'status inválido (esperado "Não Agendado", "Agendado", "Compareceu" ou "Desistiu")',
		);
	}
	return status;
}

/** The day the row's "dias restantes" was counted from, when it shows a count. */
function computedOnOf(
	daysLeft: GridCell,
	dueDate: IsoDate | null,
	status: FollowUpStatus,
): IsoDate | null {
	if (dueDate === null || !isOpen(status) || !daysLeft.formula) return null;
	const days = typeof daysLeft.value === "number" ? daysLeft.value : null;
	return days === null || !Number.isInteger(days) ? null : addDays(dueDate, -days);
}

function followUpAt(sheet: SheetGrid, row: number, date1904: boolean): FollowUpRow {
	const typed = (column: string) => typedCell(cellAt(sheet, row, column));
	const dueDate = dateIn(typed("F"), date1904);
	const status = statusIn(typed("G"));
	if (status === "scheduled" && dueDate === null) {
		throw new CellProblem('status "Agendado" sem data prevista');
	}
	return {
		row,
		appointmentId: textIn(typed("A")),
		typedPatient: textIn(typed("B")),
		dueDate,
		status,
		computedOn: computedOnOf(cellAt(sheet, row, "H"), dueDate, status),
	};
}

/**
 * Every filled row of the follow-ups sheet; unreadable rows go to `issues`.
 *
 * Example: `readFollowUpRows(sheet, false, issues)`.
 */
export function readFollowUpRows(
	sheet: SheetGrid,
	date1904: boolean,
	issues: RowNote[],
): FollowUpRow[] {
	return readTableRows(sheet, LAYOUT, issues, (row) =>
		followUpAt(sheet, row, date1904),
	);
}

/** The counts the sheet's panel shows, as its formulas left them. */
export interface SheetFollowUpPanel {
	overdue: number;
	unscheduled: number;
	scheduled: number;
	attended: number;
	dropped: number;
}

/**
 * The panel of the follow-ups sheet; null (with the reason in `issues`) when
 * the file has no computed values for it.
 *
 * Example: `readFollowUpPanel(sheet, issues)?.attended` → `3`.
 */
export function readFollowUpPanel(
	sheet: SheetGrid,
	issues: RowNote[],
): SheetFollowUpPanel | null {
	return readingRow(issues, sheet.name, PANEL_ROW, () => {
		const count = (column: string): number => {
			const value = numberIn(cellAt(sheet, PANEL_ROW, column));
			if (value === null) throw new CellProblem(`painel sem valor em ${column}`);
			return value;
		};
		// The header check comes first: a moved panel must not be read as counts.
		expectHeaders(sheet, LAYOUT.headerRow, PANEL_HEADERS);
		return {
			overdue: count("J"),
			unscheduled: count("K"),
			scheduled: count("L"),
			attended: count("M"),
			dropped: count("N"),
		};
	});
}

/**
 * The one day every open, dated row counted its days from; null when rows
 * disagree or none shows a count (then day-dependent counts cannot be compared).
 *
 * Example: `computedDayOf(rows)` → `"2026-12-10"`.
 */
export function computedDayOf(rows: readonly FollowUpRow[]): IsoDate | null {
	const days = new Set(rows.map((row) => row.computedOn).filter((day) => day !== null));
	const [only] = days;
	return days.size === 1 && only ? only : null;
}
