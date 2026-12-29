import { monthName } from "../../../components/month-labels.ts";
import { PaperLetterhead, PaperStyle } from "../../../components/paper.tsx";
import { formatDate, type IsoDate } from "../../../core/domain/dates.ts";
import { formatAmount } from "../../../core/domain/money.ts";
import type { SummaryTotals } from "../../../core/domain/summary.ts";
import type {
	StatementMonth,
	YearlyStatement,
} from "../../../core/use-cases/summaries.ts";
import { gridRows, type StatementColumn, totalsLabel, yearNote } from "./-columns.ts";
import { Figure } from "./-year-grid.tsx";

/** "1.234.567,89" and longer do not fit the usual type in fourteen columns. */
const LONG_AMOUNT = 11;

/** Whether some figure of the year needs the smaller type. */
function hasLongAmounts(
	{ months, totals }: YearlyStatement,
	columns: StatementColumn[],
): boolean {
	const rows: SummaryTotals[] = totals ? [...months, totals] : months;
	return rows.some((row) =>
		columns.some((column) => formatAmount(column.value(row)).length > LONG_AMOUNT),
	);
}

/** The current month is tinted; the ones ahead are grey and italic. */
function shade(statement: YearlyStatement, month: StatementMonth): string {
	if (month.month === statement.currentMonth) return "bg-accent";
	return month.forecast ? "text-muted-foreground italic" : "";
}

const CELL = "px-1 py-[1.1mm] text-right whitespace-nowrap";
const LABEL = "w-[42mm] px-1 py-[1.1mm] text-left wrap-anywhere";

/**
 * The year on paper, whatever the screen shows: A4 lying down, every row of the
 * statement ("Detalhes" open or not) and every month, the ones ahead in grey and
 * marked as forecast. Shows only in print.
 */
export function YearPaper({
	statement,
	columns,
	today,
}: {
	statement: YearlyStatement;
	columns: StatementColumn[];
	today: IsoDate;
}) {
	const { headlines, details } = gridRows(columns);
	const { year, months, totals } = statement;
	const title = `Resumo mensal de ${year}`;
	const type = hasLongAmounts(statement, columns) ? "text-[6.5pt]" : "text-[7.8pt]";
	return (
		<article className="paper-sheet hidden print:block">
			<PaperStyle runningHead={title} orientation="landscape" />
			<PaperLetterhead />
			<h2 className="text-lg font-semibold">{title}</h2>
			<p className="text-sm">
				{totals ? `Total de ${totalsLabel(statement)}` : "Só previsão, sem total"} ·
				Gerado em {formatDate(today)}
			</p>
			<table className={`mt-3 w-full border-collapse border tabular-nums ${type}`}>
				<caption className="sr-only">{title}</caption>
				<thead>
					<tr className="border-b align-bottom">
						<th scope="col" className={`${LABEL} font-medium`}>
							{year}
						</th>
						{months.map((month) => (
							<th
								key={month.month}
								scope="col"
								className={`${CELL} font-medium ${shade(statement, month)}`}
							>
								{monthName(month.month)}
								{month.forecast ? (
									<span className="block text-[6pt] font-normal">previsão</span>
								) : null}
							</th>
						))}
						<th scope="col" className={`${CELL} bg-muted/50 font-medium`}>
							Total
							{totals ? (
								<span className="block text-[6pt] font-normal">
									{totalsLabel(statement)}
								</span>
							) : null}
						</th>
					</tr>
				</thead>
				<tbody>
					{[...headlines, ...details].map((column, at) => (
						<tr
							key={column.key}
							className={`border-b ${at < headlines.length ? "font-semibold" : "font-normal"}`}
						>
							<th scope="row" className={`${LABEL} [font-weight:inherit]`}>
								{column.label}
							</th>
							{months.map((month) => (
								<td key={month.month} className={`${CELL} ${shade(statement, month)}`}>
									<Figure column={column} row={month} forecast={month.forecast} />
								</td>
							))}
							<td className={`${CELL} bg-muted/50 font-semibold`}>
								{totals ? (
									<Figure column={column} row={totals} forecast={false} />
								) : null}
							</td>
						</tr>
					))}
				</tbody>
			</table>
			<p className="mt-2 max-w-[90ch] text-[8pt]">{yearNote(statement)}</p>
		</article>
	);
}
