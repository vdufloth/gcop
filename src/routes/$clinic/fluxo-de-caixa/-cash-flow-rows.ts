import { type Cents, formatBRL } from "../../../core/domain/money.ts";
import type {
	CashFlowGroup,
	CashFlowLine,
	CashFlowYear,
} from "../../../core/use-cases/cash-flow.ts";
import type { CashFlowView } from "./-cash-flow-search.ts";

export type RowStyle = "section" | "group" | "item" | "total" | "balance" | "note";

/** One row of the cash flow as the screen draws it. */
export interface DisplayRow {
	key: string;
	label: string;
	style: RowStyle;
	/** Null on a section title. */
	cells: Cents[] | null;
	/** Null where a total makes no sense (running total, section title). */
	totalCents: Cents | null;
	/** A group that opens: its key, and whether it is open now. */
	toggle?: { key: string; open: boolean };
	/** A category: its cells open the expenses of that month and category. */
	categoryId?: string;
	/** Under its group: drawn indented. */
	nested?: boolean;
}

function lineRow(
	line: CashFlowLine,
	style: RowStyle,
	extra: Partial<DisplayRow> = {},
): DisplayRow {
	return {
		key: line.id,
		label: line.label,
		style,
		cells: line.cells,
		totalCents: line.totalCents,
		...extra,
	};
}

function groupRows(
	group: CashFlowLine,
	children: CashFlowLine[],
	open: boolean,
	childExtra: (line: CashFlowLine) => Partial<DisplayRow>,
): DisplayRow[] {
	const head = lineRow(group, "group", {
		toggle: children.length > 0 ? { key: group.id, open } : undefined,
	});
	if (!open) return [head];
	return [
		head,
		...children.map((child) =>
			lineRow(child, "item", {
				nested: true,
				key: `${group.id}:${child.id}`,
				...childExtra(child),
			}),
		),
	];
}

function section(key: string, label: string): DisplayRow {
	return { key, label, style: "section", cells: null, totalCents: null };
}

/** Whether the year has any open charge to show. */
export function hasReceivable(flow: Pick<CashFlowYear, "receivable">): boolean {
	return flow.receivable.cells.some((cell) => cell !== 0);
}

/** What "A receber" is and why it is in no sum. */
export const RECEIVABLE_NOTE =
	"“A receber” são as cobranças em aberto de atendimentos e de outras receitas, só para referência: não entram no saldo, no acumulado nem no total. As atrasadas e as de meses passados aparecem no mês atual; as futuras, no mês da data.";

/** Where a transfer counts, by whether its payment was registered. */
const TRANSFERS_NOTE =
	"Repasse com pagamento registrado conta no mês do pagamento; sem registro, conta como saída no mês em que está no Resumo mensal, mesmo que ainda não tenha sido pago.";
const MISSING_TRANSFERS_NOTE =
	"O que falta de um repasse pago a menos aparece em “Ainda a pagar”, no mês em que ele vence.";

/**
 * How transfers count in this cash flow; null in a year without any.
 *
 * Example: `transfersNote(flow2027)` → `"Repasse com pagamento registrado conta …"`.
 */
export function transfersNote(
	flow: Pick<CashFlowYear, "transfers" | "missingTransfersCents">,
): string | null {
	const missing = flow.missingTransfersCents > 0;
	if (!missing && flow.transfers.categories.length === 0) return null;
	return missing ? `${TRANSFERS_NOTE} ${MISSING_TRANSFERS_NOTE}` : TRANSFERS_NOTE;
}

/**
 * What December's transfers paid short lack, which this year shows nowhere
 * else; null when nothing.
 *
 * Example: `nextYearNote({ year: 2026, missingNextYearCents: 4000 })` → `"De
 * repasses de dezembro pagos a menos, falta pagar R$ 40,00: …"`.
 */
export function nextYearNote({
	year,
	missingNextYearCents,
}: Pick<CashFlowYear, "year" | "missingNextYearCents">): string | null {
	if (missingNextYearCents === 0) return null;
	return `De repasses de dezembro pagos a menos, falta pagar ${formatBRL(missingNextYearCents)}: vence em janeiro e aparece em “Ainda a pagar” de janeiro de ${year + 1}.`;
}

/**
 * How much of the year's total is still a forecast, for the total's header.
 *
 * Example: in March 2027, `totalNote(flow2027)` → `"com previsão"`; a past year → `null`.
 */
export function totalNote({ forecast }: Pick<CashFlowYear, "forecast">): string | null {
	if (!forecast.includes(true)) return null;
	return forecast.includes(false) ? "com previsão" : "previsão";
}

/**
 * The rows of the cash flow, in order: money in (opening by payment method),
 * money out (transfers, then each group opening into its categories), the
 * balance, the running total and the lines for reference. "Geral" opens every
 * group; "Por grupo" opens only the ones in `opened`.
 *
 * Example: `displayRows(flow, "groups", new Set(["inflows"]))`.
 */
export function displayRows(
	flow: CashFlowYear,
	view: CashFlowView,
	opened: ReadonlySet<string>,
): DisplayRow[] {
	const isOpen = (key: string) => view === "all" || opened.has(key);
	const none = () => ({});
	const expenseGroup = (group: CashFlowGroup) =>
		groupRows(group, group.categories, isOpen(group.id), (category) => ({
			categoryId: category.id,
		}));
	const rows: DisplayRow[] = [
		section("in", "Entradas"),
		...groupRows(flow.inflows, flow.byMethod, isOpen(flow.inflows.id), none),
		section("out", "Saídas"),
		...groupRows(
			flow.transfers,
			flow.transfers.categories,
			isOpen(flow.transfers.id),
			none,
		),
		...flow.groups.flatMap(expenseGroup),
		lineRow(flow.outflows, "total", { label: "Total de saídas" }),
		lineRow(flow.balance, "balance"),
		{
			key: "cumulative",
			label: "Acumulado no ano",
			style: "total",
			cells: flow.cumulative,
			totalCents: null,
		},
	];
	if (hasReceivable(flow)) {
		// Without a total: it is never part of one.
		rows.push(
			lineRow(flow.receivable, "note", {
				label: "A receber (não entra no saldo)",
				totalCents: null,
			}),
		);
	}
	if (flow.unpaid.cells.some((cell) => cell !== 0)) {
		rows.push(
			lineRow(flow.unpaid, "note", { label: "Ainda a pagar (não entra no saldo)" }),
		);
	}
	rows.push(
		lineRow(flow.taxReference, "note", {
			label: "Imposto das notas do mês anterior (referência)",
		}),
	);
	return rows;
}
