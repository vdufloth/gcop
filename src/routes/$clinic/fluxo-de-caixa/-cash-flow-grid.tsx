import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useId } from "react";
import { shortMonth } from "../../../components/month-labels.ts";
import {
	FORECAST_CELL,
	STICKY_FIRST,
	WideTableFrame,
} from "../../../components/wide-table.tsx";
import { formatMonth, type YearMonth } from "../../../core/domain/dates.ts";
import { type Cents, formatAmount } from "../../../core/domain/money.ts";
import type { CashFlowYear } from "../../../core/use-cases/cash-flow.ts";
import {
	type DisplayRow,
	hasReceivable,
	nextYearNote,
	RECEIVABLE_NOTE,
	type RowStyle,
	totalNote,
	transfersNote,
} from "./-cash-flow-rows.ts";

const ROW_LOOK: Record<RowStyle, string> = {
	section: "bg-muted/60 text-xs font-semibold text-muted-foreground",
	group: "border-b font-medium",
	item: "border-b text-muted-foreground",
	total: "border-b bg-muted/30 font-medium",
	balance: "border-b-2 bg-muted/50 font-semibold",
	note: "border-b italic text-muted-foreground",
};

/** A row's name, with the button that opens or closes its group. */
export function RowLabel({
	row,
	onToggle,
}: {
	row: DisplayRow;
	onToggle: (key: string) => void;
}) {
	if (!row.toggle) {
		return <span className={row.nested ? "block pl-6" : ""}>{row.label}</span>;
	}
	const Icon = row.toggle.open ? ChevronDown : ChevronRight;
	const key = row.toggle.key;
	return (
		<button
			type="button"
			aria-expanded={row.toggle.open}
			className="-my-1 flex min-h-9 w-full items-center max-xl:min-h-11 gap-1 text-left hover:underline"
			onClick={() => onToggle(key)}
		>
			<Icon aria-hidden="true" className="size-4 shrink-0" />
			{row.label}
		</button>
	);
}

function Amount({ cents, forecast = false }: { cents: Cents; forecast?: boolean }) {
	if (cents === 0) return <span className="text-muted-foreground">—</span>;
	return (
		<span className={cents < 0 && !forecast ? "text-urgency-overdue" : ""}>
			{formatAmount(cents)}
		</span>
	);
}

function Cell({
	clinic,
	row,
	month,
	cents,
	forecast,
}: {
	clinic: string;
	row: DisplayRow;
	month: YearMonth;
	cents: Cents;
	forecast: boolean;
}) {
	const look = `px-1.5 py-2 text-right whitespace-nowrap ${forecast ? FORECAST_CELL : ""}`;
	if (!row.categoryId || cents === 0) {
		return (
			<td className={look}>
				<Amount cents={cents} forecast={forecast} />
			</td>
		);
	}
	return (
		<td className={look}>
			<Link
				to="/$clinic/despesas"
				params={{ clinic }}
				search={{ month, category: row.categoryId, basis: "cash" }}
				className="underline-offset-4 hover:underline"
				aria-label={`${row.label}, ${formatMonth(month)}: ${formatAmount(cents)}. Ver as despesas`}
			>
				{formatAmount(cents)}
			</Link>
		</td>
	);
}

function legend(flow: CashFlowYear): string {
	return [
		"Valores em R$. Até o mês atual, o que entrou e o que foi pago (pela data do pagamento).",
		flow.forecast.includes(true)
			? "Os meses em itálico são previsão: as despesas que vencem neles. O total do ano soma também esses meses."
			: null,
		transfersNote(flow),
		nextYearNote(flow),
		hasReceivable(flow) ? RECEIVABLE_NOTE : null,
		"Clique no valor de uma categoria para ver as despesas.",
	]
		.filter(Boolean)
		.join(" ");
}

/**
 * Wide screens: the year as a grid, one row per line of the cash flow and one
 * column per month, with the year's total last. Months ahead of the current
 * one are grey: a forecast, which the year's total says it includes. A category's amount opens its expenses of that
 * month.
 */
export function CashFlowGrid({
	clinic,
	flow,
	rows,
	onToggle,
}: {
	clinic: string;
	flow: CashFlowYear;
	rows: DisplayRow[];
	onToggle: (key: string) => void;
}) {
	const legendId = useId();
	const note = totalNote(flow);
	return (
		<WideTableFrame>
			<table
				className="w-full border-collapse text-xs tabular-nums"
				aria-describedby={legendId}
			>
				<caption className="sr-only">Fluxo de caixa de {flow.year}</caption>
				<thead>
					<tr className="border-b text-muted-foreground">
						<th scope="col" className={`${STICKY_FIRST} px-3 py-2 font-medium`}>
							Linha
						</th>
						{flow.months.map((month, at) => (
							<th
								key={month}
								scope="col"
								className={`px-1.5 py-2 text-right font-medium ${flow.forecast[at] ? FORECAST_CELL : ""}`}
							>
								<abbr title={formatMonth(month)} className="no-underline">
									{shortMonth(month)}
								</abbr>
								{flow.forecast[at] ? (
									<span className="block text-[0.65rem] font-normal">previsão</span>
								) : null}
							</th>
						))}
						<th scope="col" className="px-1.5 py-2 text-right font-medium">
							Total
							{note ? (
								<span className="block text-[0.65rem] font-normal whitespace-nowrap">
									{note}
								</span>
							) : null}
						</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.key} className={ROW_LOOK[row.style]}>
							<th
								scope="row"
								colSpan={row.cells ? 1 : flow.months.length + 2}
								className={`${STICKY_FIRST} min-w-52 px-3 py-1.5 font-[inherit] ${row.style === "section" ? "bg-muted" : ""}`}
							>
								<RowLabel row={row} onToggle={onToggle} />
							</th>
							{row.cells?.map((cents, at) => (
								<Cell
									key={flow.months[at]}
									clinic={clinic}
									row={row}
									month={flow.months[at] as YearMonth}
									cents={cents}
									forecast={flow.forecast[at] === true}
								/>
							))}
							{row.cells ? (
								<td className="px-1.5 py-2 text-right whitespace-nowrap">
									{row.totalCents === null ? null : <Amount cents={row.totalCents} />}
								</td>
							) : null}
						</tr>
					))}
				</tbody>
			</table>
			<p id={legendId} className="px-3 py-2 text-xs text-muted-foreground">
				{legend(flow)}
			</p>
		</WideTableFrame>
	);
}
