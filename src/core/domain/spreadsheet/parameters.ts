import { isKnownYear } from "../dates.ts";
import type { BasisPoints } from "../money.ts";
import { searchKey } from "../text.ts";
import {
	CellProblem,
	cellAt,
	expectHeaders,
	numberIn,
	type RowNote,
	rateIn,
	readingRow,
	type SheetGrid,
	textIn,
} from "./grid.ts";

/* The "Parâmetros" sheet: the lists and rates every other sheet of 2026 used. */

export const PARAMETERS_SHEET = "Parâmetros";

/** What the sheet calls an appointment of the clinic alone; not a partner. */
const NO_PARTNER_KEY = searchKey("Sem parceiro");

/** Where the sheet keeps each value; its formulas point at these same cells. */
const PARTNER_ROWS = { first: 6, last: 11 };
const LIST_FIRST_ROW = 5;
const TAX_RATE_ROW = 14;
const ALERT_DAYS_ROW = 17;
const YEAR_ROW = 20;

export interface SheetPartner {
	name: string;
	commissionRateBps: BasisPoints;
}

export interface SheetParameters {
	/** The year every month of the workbook belongs to. */
	year: number;
	/** Rate applied to an appointment with an invoice. */
	taxRateBps: BasisPoints;
	followUpAlertDays: number;
	partners: SheetPartner[];
	paymentMethods: string[];
	procedures: string[];
}

/** Whether a partner cell means "no partner". */
export function isNoPartner(name: string | null): boolean {
	return name === null || searchKey(name) === NO_PARTNER_KEY;
}

function partnersOf(sheet: SheetGrid, issues: RowNote[]): SheetPartner[] {
	const partners: SheetPartner[] = [];
	for (let row = PARTNER_ROWS.first; row <= PARTNER_ROWS.last; row++) {
		const partner = readingRow(issues, sheet.name, row, () => {
			const name = textIn(cellAt(sheet, row, "A"));
			if (isNoPartner(name)) return null;
			const rate = rateIn(cellAt(sheet, row, "B"));
			if (rate === null) throw new CellProblem("parceiro sem % de comissão");
			return { name: name as string, commissionRateBps: rate };
		});
		if (partner) partners.push(partner);
	}
	return partners;
}

/** The texts of a list column, from its first row down, skipping gaps. */
function listOf(sheet: SheetGrid, column: string): string[] {
	const items: string[] = [];
	for (let row = LIST_FIRST_ROW; row <= sheet.rows.length; row++) {
		const item = textIn(cellAt(sheet, row, column));
		if (item !== null) items.push(item);
	}
	return items;
}

function wholeIn(sheet: SheetGrid, row: number, label: string): number {
	const value = numberIn(cellAt(sheet, row, "B"));
	if (value === null || !Number.isInteger(value) || value < 0) {
		throw new CellProblem(`${label} inválido (esperado um número inteiro em B${row})`);
	}
	return value;
}

function yearOf(sheet: SheetGrid): number {
	const year = wholeIn(sheet, YEAR_ROW, "ano de referência");
	if (!isKnownYear(year)) throw new CellProblem("ano de referência fora de 2000–2099");
	return year;
}

function assertLayout(sheet: SheetGrid): void {
	expectHeaders(sheet, 5, { A: "Parceiro", B: "% Comissão" });
	expectHeaders(sheet, 4, { E: "Formas de pagamento", G: "Procedimentos" });
	expectHeaders(sheet, TAX_RATE_ROW, { A: "Alíquota" });
	expectHeaders(sheet, ALERT_DAYS_ROW, { A: "Dias de antecedência" });
	expectHeaders(sheet, YEAR_ROW, { A: "Ano de referência" });
}

/**
 * Reads the parameters sheet; null (with the reason in `issues`) when it is
 * not laid out as the 2026 workbook.
 *
 * Example: `readParameters(sheet, issues)?.taxRateBps` → `600`.
 */
export function readParameters(
	sheet: SheetGrid,
	issues: RowNote[],
): SheetParameters | null {
	return readingRow(issues, sheet.name, null, () => {
		assertLayout(sheet);
		const taxRateBps = rateIn(cellAt(sheet, TAX_RATE_ROW, "B"));
		if (taxRateBps === null) throw new CellProblem("alíquota vazia (B14)");
		return {
			year: yearOf(sheet),
			taxRateBps,
			followUpAlertDays: wholeIn(sheet, ALERT_DAYS_ROW, "alerta de retorno"),
			partners: partnersOf(sheet, issues),
			paymentMethods: listOf(sheet, "E"),
			procedures: listOf(sheet, "G"),
		};
	});
}
