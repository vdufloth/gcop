import { monthName } from "../../../components/month-labels.ts";
import { yearOf } from "../../../core/domain/dates.ts";
import { type SummaryTotals, transferOf } from "../../../core/domain/summary.ts";
import type {
	StatementMonth,
	StatementPartner,
	YearlyStatement,
} from "../../../core/use-cases/summaries.ts";

/** One column of the yearly statement, in the spreadsheet's order. */
export interface StatementColumn {
	key: string;
	label: string;
	/** A count is shown as a plain number; everything else is money. */
	count?: boolean;
	/** The figure of this column in a month, or in the year's totals. */
	value: (row: SummaryTotals) => number;
}

/**
 * The columns of the statement: the fixed ones plus one transfer column per
 * partner of the year and, when appointments without a partner carried material,
 * one for that material ("Repasse sem parceiro"), so the transfer columns add
 * up to commissions plus material.
 *
 * "Pago a mais" (received beyond the amount of an appointment) comes last, only in a
 * year that has some: as in the month's detail, it is not taken off "Em aberto".
 *
 * Example: `statementColumns([{ partnerId, name: "Parceira A" }])` has a
 * "Repasse Parceira A" column between "Material" and "Lucro antes das despesas".
 */
export function statementColumns(
	partners: StatementPartner[],
	{ overpaid = false }: { overpaid?: boolean } = {},
): StatementColumn[] {
	const transfers = partners.map(
		(partner): StatementColumn => ({
			key: `transfer:${partner.partnerId ?? ""}`,
			label: `Repasse ${partner.name ?? "sem parceiro"}`,
			value: (row) => transferOf(row, partner.partnerId),
		}),
	);
	return [
		{
			key: "appointments",
			label: "Atendimentos",
			count: true,
			value: (row) => row.appointmentCount,
		},
		{
			key: "value",
			label: "Valor dos atendimentos",
			value: (row) => row.billedCents,
		},
		{ key: "revenue", label: "Faturamento", value: (row) => row.invoicedCents },
		{ key: "received", label: "Recebido", value: (row) => row.receivedCents },
		{ key: "tax", label: "Imposto", value: (row) => row.taxCents },
		{ key: "commission", label: "Comissões", value: (row) => row.commissionCents },
		{ key: "material", label: "Material", value: (row) => row.materialCents },
		...transfers,
		{
			key: "profit",
			label: "Lucro antes das despesas",
			value: (row) => row.profitBeforeExpensesCents,
		},
		{ key: "expenses", label: "Despesas", value: (row) => row.expensesCents },
		{ key: "net", label: "Lucro líquido", value: (row) => row.netProfitCents },
		{ key: "open", label: "Em aberto", value: (row) => row.openCents },
		...(overpaid ? [OVERPAID_COLUMN] : []),
	];
}

const OVERPAID_COLUMN: StatementColumn = {
	key: "overpaid",
	label: "Pago a mais",
	value: (row) => row.overpaidCents,
};

/**
 * Whether some month of the year received more than an appointment's amount.
 *
 * Example: `hasOverpayment(statement2027)` → `true` when January has an overpaid appointment.
 */
export function hasOverpayment(statement: Pick<YearlyStatement, "months">): boolean {
	return statement.months.some((month) => month.overpaidCents > 0);
}

/**
 * Whether a month has nothing at all: no appointments, invoices, receipts or expenses.
 *
 * Example: `isQuietMonth(summaryOfAnEmptyMonth)` → `true`.
 */
export function isQuietMonth(row: SummaryTotals): boolean {
	return (
		row.appointmentCount === 0 &&
		row.invoicedCents === 0 &&
		row.receivedCents === 0 &&
		row.expensesCents === 0 &&
		row.materialCents === 0
	);
}

/**
 * Whether a month ahead has only expenses: its other figures are all zero, and
 * its profit says everything.
 *
 * Example: December, with only the rent generated → `true`.
 */
export function hasOnlyExpenses(month: StatementMonth): boolean {
	const { forecast, expensesCents } = month;
	return forecast && expensesCents > 0 && isQuietMonth({ ...month, expensesCents: 0 });
}

/**
 * What the totals row is called: the year, and up to which month it adds when
 * the year is not over.
 *
 * Example: in March 2027, `totalsLabel(statement2027)` → `"2027 até março"`;
 * for a past year, `"2026"`.
 */
export function totalsLabel(
	statement: Pick<YearlyStatement, "year" | "totalsThrough">,
): string {
	const through = statement.totalsThrough;
	if (through === null || through.endsWith("-12")) return String(statement.year);
	return `${statement.year} até ${monthName(through).toLowerCase()}`;
}

/** The months of a year as a phone lists them (see `monthCardGroups`). */
export interface MonthCardGroups {
	realized: StatementMonth[];
	forecast: StatementMonth[];
}

/**
 * The order of the month cards: what has happened apart from what is forecast.
 * In the clinic's current year the current month comes first and the earlier
 * ones follow, newest first; a past year keeps January first.
 *
 * Example: in March 2027, `monthCardGroups(statement2027).realized` is March,
 * February, January and `.forecast` is April to December.
 */
export function monthCardGroups(
	statement: Pick<YearlyStatement, "year" | "currentMonth" | "months">,
): MonthCardGroups {
	const realized = statement.months.filter((month) => !month.forecast);
	const forecast = statement.months.filter((month) => month.forecast);
	const running = yearOf(statement.currentMonth) === statement.year;
	return { realized: running ? realized.reverse() : realized, forecast };
}

/** The month's headline figures, in the order of its cards: the grid's first rows. */
const HEADLINE_KEYS = ["revenue", "received", "open", "net"];

/** The rows of the year grid: the headline figures, then the rest under "Detalhes". */
export interface GridRows {
	headlines: StatementColumn[];
	details: StatementColumn[];
}

/**
 * Splits the statement's columns into the rows of the year grid: the month's
 * four headline figures first and every other column, in the statement's
 * order, as details.
 *
 * Example: `gridRows(statementColumns([])).headlines.map((row) => row.label)` →
 * `["Faturamento", "Recebido", "Em aberto", "Lucro líquido"]`.
 */
export function gridRows(columns: StatementColumn[]): GridRows {
	const headlines = HEADLINE_KEYS.flatMap(
		(key) => columns.find((column) => column.key === key) ?? [],
	);
	const details = columns.filter((column) => !HEADLINE_KEYS.includes(column.key));
	return { headlines, details };
}

const BASIS =
	"Valores em R$. Faturamento e imposto seguem a emissão das notas fiscais; recebido e comissões, a data do pagamento; atendimentos, material e em aberto, a data do atendimento.";

/**
 * What the figures of the year follow, and what its months ahead are; `tip` is
 * what only the screen can say.
 *
 * Example: `yearNote(statement2026)` → "Valores em R$. Faturamento e imposto …".
 */
export function yearNote(
	statement: Pick<YearlyStatement, "months" | "totals">,
	tip?: string,
): string {
	const forecast = statement.months.some((month) => month.forecast)
		? statement.totals === null
			? "O ano ainda não começou: todos os meses são previsão e não há total realizado."
			: "Os meses em itálico ainda não chegaram: são previsão (as despesas já registradas contam) e ficam fora do total."
		: null;
	return [BASIS, tip, forecast].filter(Boolean).join(" ");
}
