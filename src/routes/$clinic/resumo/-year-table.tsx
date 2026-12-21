import { Link } from "@tanstack/react-router";
import { useId } from "react";
import { monthName } from "../../../components/month-labels.ts";
import { STICKY_FIRST, WideTableFrame } from "../../../components/wide-table.tsx";
import { formatAmount } from "../../../core/domain/money.ts";
import type { SummaryTotals } from "../../../core/domain/summary.ts";
import type {
	StatementMonth,
	YearlyStatement,
} from "../../../core/use-cases/summaries.ts";
import { type StatementColumn, totalsLabel } from "./-columns.ts";

const stickyFirst = `${STICKY_FIRST} px-3 py-2`;

/**
 * A figure of the table: counts as they are, money without "R$", losses in
 * red. A forecast is all muted: a loss that has not happened is not shown as one.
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
	const tone = value < 0 && !forecast ? "text-destructive" : "";
	return (
		<span className={value === 0 ? "text-muted-foreground" : tone}>
			{formatAmount(value)}
		</span>
	);
}

function Figures({
	columns,
	row,
	forecast = false,
}: {
	columns: StatementColumn[];
	row: SummaryTotals;
	forecast?: boolean;
}) {
	return columns.map((column) => (
		<td key={column.key} className="px-2 py-2 text-right whitespace-nowrap">
			<Figure column={column} row={row} forecast={forecast} />
		</td>
	));
}

function MonthRow({
	clinic,
	month,
	columns,
}: {
	clinic: string;
	month: StatementMonth;
	columns: StatementColumn[];
}) {
	return (
		<tr
			className={`border-b ${month.forecast ? "text-muted-foreground italic" : ""}`}
			data-forecast={month.forecast || undefined}
		>
			<th scope="row" className={`${stickyFirst} font-medium whitespace-nowrap`}>
				<Link
					to="/$clinic/resumo/$month"
					params={{ clinic, month: month.month }}
					preload={false}
					className="underline underline-offset-4"
				>
					{monthName(month.month)}
				</Link>
				{month.forecast ? <span className="ml-1 text-[11px]">(previsão)</span> : null}
			</th>
			<Figures columns={columns} row={month} forecast={month.forecast} />
		</tr>
	);
}

function legend(statement: YearlyStatement): string {
	const basis =
		"Valores em R$. Faturamento, lançamentos, material e em aberto seguem a data do lançamento; recebido, imposto, comissões e lucro, a data do pagamento.";
	if (!statement.months.some((month) => month.forecast)) return basis;
	const forecast =
		statement.totals === null
			? " O ano ainda não começou: todos os meses são previsão e não há total realizado."
			: " Os meses em cinza ainda não chegaram: são previsão (as despesas já lançadas contam) e ficam fora do total.";
	return basis + forecast;
}

/**
 * Wide screens: the year as the spreadsheet's "Resumo Mensal", one row per
 * month and the totals of what has already happened. The month's name opens
 * its detail. The first column stays in place when the table scrolls sideways.
 */
export function YearTable({
	clinic,
	statement,
	columns,
}: {
	clinic: string;
	statement: YearlyStatement;
	columns: StatementColumn[];
}) {
	const legendId = useId();
	return (
		<WideTableFrame>
			{/* A short name for the table; the legend (under it) is its description. */}
			<table
				className="w-full border-collapse text-xs tabular-nums"
				aria-describedby={legendId}
			>
				<caption className="sr-only">Resumo de {statement.year}</caption>
				<thead>
					<tr className="border-b align-bottom text-muted-foreground">
						<th scope="col" className={`${stickyFirst} font-medium`}>
							Mês
						</th>
						{columns.map((column) => (
							<th
								key={column.key}
								scope="col"
								className="max-w-24 px-2 py-2 text-right font-medium"
							>
								{column.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{statement.months.map((month) => (
						<MonthRow
							key={month.month}
							clinic={clinic}
							month={month}
							columns={columns}
						/>
					))}
				</tbody>
				{statement.totals ? (
					<tfoot>
						<tr className="bg-muted/50 font-semibold">
							<th scope="row" className={`${stickyFirst} bg-muted whitespace-nowrap`}>
								{totalsLabel(statement)}
							</th>
							<Figures columns={columns} row={statement.totals} />
						</tr>
					</tfoot>
				) : null}
			</table>
			<p id={legendId} className="px-3 py-2 text-xs text-muted-foreground">
				{legend(statement)}
			</p>
		</WideTableFrame>
	);
}
