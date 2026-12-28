import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { monthName } from "../../../components/month-labels.ts";
import {
	FORECAST_CELL,
	STICKY_FIRST,
	WideTableFrame,
} from "../../../components/wide-table.tsx";
import { formatAmount } from "../../../core/domain/money.ts";
import type { SummaryTotals } from "../../../core/domain/summary.ts";
import type {
	StatementMonth,
	YearlyStatement,
} from "../../../core/use-cases/summaries.ts";
import { gridRows, type StatementColumn, totalsLabel } from "./-columns.ts";

const stickyFirst = `${STICKY_FIRST} min-w-52 px-3 py-2`;

/** The shade of a month's column: the current month is between lines, a forecast is muted. */
function monthShade(statement: YearlyStatement, month: StatementMonth): string {
	if (month.month === statement.currentMonth) return "border-x border-primary/40";
	return month.forecast ? FORECAST_CELL : "";
}

/**
 * A figure of the grid: counts as they are, money without "R$", zero as a
 * dash, losses in red. A forecast is never red: a loss that has not happened
 * is not shown as one.
 */
function Figure({
	column,
	row,
	forecast,
}: {
	column: StatementColumn;
	row: SummaryTotals;
	forecast: boolean;
}) {
	const value = column.value(row);
	if (column.count) return <>{value}</>;
	if (value === 0) return <span className="text-muted-foreground">—</span>;
	const tone = value < 0 && !forecast ? "text-destructive" : "";
	return <span className={tone}>{formatAmount(value)}</span>;
}

function FigureRow({
	statement,
	column,
	strong,
}: {
	statement: YearlyStatement;
	column: StatementColumn;
	strong: boolean;
}) {
	return (
		<tr
			className={`border-b ${strong ? "text-[0.8125rem] font-medium" : "text-muted-foreground"}`}
		>
			<th
				scope="row"
				className={`${stickyFirst} font-[inherit] ${strong ? "" : "pl-9"}`}
			>
				{column.label}
			</th>
			{statement.months.map((month) => (
				<td
					key={month.month}
					className={`px-1.5 py-2 text-right whitespace-nowrap ${monthShade(statement, month)}`}
				>
					<Figure column={column} row={month} forecast={month.forecast} />
				</td>
			))}
			<td className="bg-muted/50 px-1.5 py-2 text-right font-semibold whitespace-nowrap">
				{statement.totals ? (
					<Figure column={column} row={statement.totals} forecast={false} />
				) : null}
			</td>
		</tr>
	);
}

function MonthHeader({
	clinic,
	statement,
	month,
}: {
	clinic: string;
	statement: YearlyStatement;
	month: StatementMonth;
}) {
	const isCurrent = month.month === statement.currentMonth;
	const note = isCurrent ? "mês atual" : month.forecast ? "previsão" : null;
	return (
		<th
			scope="col"
			aria-current={isCurrent ? "date" : undefined}
			className={`px-1.5 py-2 text-right font-medium ${monthShade(statement, month)}`}
		>
			<Link
				to="/$clinic/resumo/$month"
				params={{ clinic, month: month.month }}
				preload={false}
				className="underline underline-offset-4"
			>
				{monthName(month.month)}
			</Link>
			{note ? (
				<span className="block text-[0.65rem] font-normal whitespace-nowrap">
					{note}
				</span>
			) : null}
		</th>
	);
}

function legend(statement: YearlyStatement): string {
	const basis =
		"Valores em R$. Faturamento e imposto seguem a emissão das notas fiscais; recebido e comissões, a data do pagamento; atendimentos, material e em aberto, a data do atendimento. Clique no mês para ver de onde vem cada número.";
	if (!statement.months.some((month) => month.forecast)) return basis;
	const forecast =
		statement.totals === null
			? " O ano ainda não começou: todos os meses são previsão e não há total realizado."
			: " Os meses em itálico ainda não chegaram: são previsão (as despesas já registradas contam) e ficam fora do total.";
	return basis + forecast;
}

/**
 * Wide screens: the year as a grid, the month's four headline figures in the
 * first rows and one column per month, with the total of what has already
 * happened last. "Detalhes" opens every other figure of the statement. A
 * month's name opens its detail.
 */
export function YearGrid({
	clinic,
	statement,
	columns,
}: {
	clinic: string;
	statement: YearlyStatement;
	columns: StatementColumn[];
}) {
	const legendId = useId();
	const [detailed, setDetailed] = useState(false);
	const { headlines, details } = gridRows(columns);
	const Chevron = detailed ? ChevronDown : ChevronRight;
	return (
		<WideTableFrame>
			{/* A short name for the table; the legend (under it) is its description. */}
			<table
				className="w-full border-collapse text-xs tabular-nums"
				aria-describedby={legendId}
			>
				<caption className="sr-only">Resumo mensal de {statement.year}</caption>
				<thead>
					<tr className="border-b align-bottom text-muted-foreground">
						<th scope="col" className={`${stickyFirst} font-medium`}>
							{statement.year}
						</th>
						{statement.months.map((month) => (
							<MonthHeader
								key={month.month}
								clinic={clinic}
								statement={statement}
								month={month}
							/>
						))}
						<th scope="col" className="bg-muted/50 px-1.5 py-2 text-right font-medium">
							Total
							{statement.totals ? (
								<span className="block text-[0.65rem] font-normal whitespace-nowrap">
									{totalsLabel(statement)}
								</span>
							) : null}
						</th>
					</tr>
				</thead>
				<tbody>
					{headlines.map((column) => (
						<FigureRow key={column.key} statement={statement} column={column} strong />
					))}
					<tr className="border-b bg-muted/40">
						<th
							scope="row"
							colSpan={statement.months.length + 2}
							className={`${stickyFirst} bg-muted font-medium`}
						>
							<button
								type="button"
								aria-expanded={detailed}
								className="-my-1 flex min-h-9 items-center gap-1 text-left text-sm hover:underline"
								onClick={() => setDetailed(!detailed)}
							>
								<Chevron aria-hidden="true" className="size-4 shrink-0" />
								Detalhes
							</button>
						</th>
					</tr>
					{detailed
						? details.map((column) => (
								<FigureRow
									key={column.key}
									statement={statement}
									column={column}
									strong={false}
								/>
							))
						: null}
				</tbody>
			</table>
			<p id={legendId} className="px-3 py-2 text-xs text-muted-foreground">
				{legend(statement)}
			</p>
		</WideTableFrame>
	);
}
