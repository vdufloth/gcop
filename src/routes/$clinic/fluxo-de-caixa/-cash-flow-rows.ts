import type { Cents } from "../../../core/domain/money.ts";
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

/**
 * The rows of the cash flow, in order: money in (opening by payment method),
 * money out (transfers, then each group opening into its categories), the
 * balance, the running total and two lines for reference. "Geral" opens every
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
	if (flow.unpaid.cells.some((cell) => cell !== 0)) {
		rows.push(
			lineRow(flow.unpaid, "note", { label: "Ainda a pagar (não entra no saldo)" }),
		);
	}
	rows.push(
		lineRow(flow.taxReference, "note", {
			label: "Imposto calculado nos recebimentos (referência)",
		}),
	);
	return rows;
}
