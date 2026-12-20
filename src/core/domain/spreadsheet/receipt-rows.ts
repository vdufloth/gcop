import type { IsoDate } from "../dates.ts";
import type { Cents } from "../money.ts";
import {
	cellAt,
	centsIn,
	dateIn,
	type RowNote,
	readTableRows,
	required,
	type SheetGrid,
	type TableLayout,
	textIn,
	typedCell,
} from "./grid.ts";

/* The "Recebimentos" sheet, one row per payment or instalment. */

export const RECEIPTS_SHEET = "Recebimentos";
/** The date and the amount: text there gets a warning (`warnTextCells`). */
export const RECEIPT_NUMBER_CELLS = { headerRow: 3, columns: ["A", "E"] };

const LAYOUT: TableLayout = {
	headerRow: 3,
	headers: {
		A: "Data do Recebimento",
		B: "ID do Atendimento",
		E: "Valor Recebido",
		F: "Forma de Pagamento",
		M: "Observações",
	},
	typedColumns: ["A", "B", "E", "F", "M"],
};

export interface ReceiptRow {
	row: number;
	date: IsoDate;
	/** The visible id of the appointment it pays. */
	appointmentId: string;
	/** Null: the row has a date and an appointment but no amount. */
	amountCents: Cents | null;
	paymentMethod: string | null;
	notes: string | null;
}

function receiptAt(sheet: SheetGrid, row: number, date1904: boolean): ReceiptRow {
	const typed = (column: string) => typedCell(cellAt(sheet, row, column));
	return {
		row,
		date: required(dateIn(typed("A"), date1904), "sem data"),
		appointmentId: required(textIn(typed("B")), "sem ID do atendimento"),
		amountCents: centsIn(typed("E")),
		paymentMethod: textIn(typed("F")),
		notes: textIn(typed("M")),
	};
}

/**
 * Every filled row of the receipts sheet; unreadable rows go to `issues`.
 *
 * Example: `readReceiptRows(sheet, false, issues)`.
 */
export function readReceiptRows(
	sheet: SheetGrid,
	date1904: boolean,
	issues: RowNote[],
): ReceiptRow[] {
	return readTableRows(sheet, LAYOUT, issues, (row) => receiptAt(sheet, row, date1904));
}
