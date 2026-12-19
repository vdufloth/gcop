import { Link } from "@tanstack/react-router";
import { monthName } from "../../../components/month-labels.ts";
import { moneyInputValue } from "../../../core/domain/money.ts";
import type { SummaryTotals } from "../../../core/domain/summary.ts";
import type { YearlyStatement } from "../../../core/use-cases/summaries.ts";
import type { StatementColumn } from "./-columns.ts";

const stickyFirst = "sticky left-0 z-10 bg-background px-3 py-2 text-left";

/** A figure of the table: counts as they are, money without "R$", losses in red. */
function Figure({ column, row }: { column: StatementColumn; row: SummaryTotals }) {
	const value = column.value(row);
	if (column.count) return <>{value}</>;
	const tone =
		value < 0 ? "text-destructive" : value === 0 ? "text-muted-foreground" : "";
	return <span className={tone}>{moneyInputValue(value)}</span>;
}

function Figures({ columns, row }: { columns: StatementColumn[]; row: SummaryTotals }) {
	return columns.map((column) => (
		<td key={column.key} className="px-2 py-2 text-right whitespace-nowrap">
			<Figure column={column} row={row} />
		</td>
	));
}

/**
 * Wide screens: the year as the spreadsheet's "Resumo Mensal", one row per
 * month and the totals of the year. The month's name opens its detail. The
 * first column stays in place when the table scrolls sideways.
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
	return (
		<div className="overflow-x-auto rounded-lg border">
			<table className="w-full border-collapse text-xs tabular-nums">
				<caption className="caption-bottom px-3 py-2 text-left text-muted-foreground">
					Valores em R$. Faturamento, lançamentos, material e em aberto seguem a data do
					lançamento; recebido, imposto, comissões e lucro, a data do pagamento.
				</caption>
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
						<tr key={month.month} className="border-b">
							<th scope="row" className={`${stickyFirst} font-medium`}>
								<Link
									to="/$clinic/resumo/$month"
									params={{ clinic, month: month.month }}
									preload={false}
									className="underline underline-offset-4"
								>
									{monthName(month.month)}
								</Link>
							</th>
							<Figures columns={columns} row={month} />
						</tr>
					))}
				</tbody>
				<tfoot>
					<tr className="bg-muted/50 font-semibold">
						<th scope="row" className={`${stickyFirst} bg-muted`}>
							{statement.year}
						</th>
						<Figures columns={columns} row={statement.totals} />
					</tr>
				</tfoot>
			</table>
		</div>
	);
}
