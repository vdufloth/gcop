import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { monthName } from "../../../components/month-labels.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type { MonthlySummary, SummaryTotals } from "../../../core/domain/summary.ts";
import { counted } from "../../../core/domain/text.ts";
import type { YearlyStatement } from "../../../core/use-cases/summaries.ts";
import { isQuietMonth, type StatementColumn } from "./-columns.ts";

function amountOf(column: StatementColumn, row: SummaryTotals): string {
	const value = column.value(row);
	return column.count ? String(value) : formatBRL(value);
}

/** Every column of the statement for one row, as label and amount lines. */
export function FigureList({
	columns,
	row,
}: {
	columns: StatementColumn[];
	row: SummaryTotals;
}) {
	return (
		<dl className="divide-y text-sm">
			{columns.map((column) => (
				<div
					key={column.key}
					className="flex items-baseline justify-between gap-3 py-1.5"
				>
					<dt className="min-w-0 break-words text-muted-foreground">{column.label}</dt>
					<dd
						className={`shrink-0 font-medium whitespace-nowrap tabular-nums ${
							column.value(row) < 0 ? "text-destructive" : ""
						}`}
					>
						{amountOf(column, row)}
					</dd>
				</div>
			))}
		</dl>
	);
}

const HEADLINES: { label: string; value: (month: MonthlySummary) => number }[] = [
	{ label: "Faturamento", value: (month) => month.revenueCents },
	{ label: "Recebido", value: (month) => month.receivedCents },
	{ label: "Lucro líquido", value: (month) => month.netProfitCents },
	{ label: "Em aberto", value: (month) => month.openCents },
];

function MonthCard({ clinic, month }: { clinic: string; month: MonthlySummary }) {
	const quiet = isQuietMonth(month);
	return (
		<li>
			<Link
				to="/$clinic/resumo/$month"
				params={{ clinic, month: month.month }}
				preload={false}
				className="block rounded-lg border p-3 hover:bg-accent"
			>
				<div className="flex items-center justify-between gap-2">
					<h3 className="font-medium">{monthName(month.month)}</h3>
					<span className="flex items-center gap-1 text-xs text-muted-foreground">
						{quiet
							? "sem movimento"
							: counted(month.entryCount, "lançamento", "lançamentos")}
						<ChevronRight aria-hidden="true" className="size-4" />
					</span>
				</div>
				{quiet ? null : (
					<dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
						{HEADLINES.map((headline) => (
							<div key={headline.label} className="min-w-0">
								<dt className="text-xs text-muted-foreground">{headline.label}</dt>
								<dd
									className={`text-sm font-medium whitespace-nowrap tabular-nums ${
										headline.value(month) < 0 ? "text-destructive" : ""
									}`}
								>
									{formatBRL(headline.value(month))}
								</dd>
							</div>
						))}
					</dl>
				)}
			</Link>
		</li>
	);
}

/**
 * Phones: the wide table does not fit, so the year's totals come as a list
 * with every column and each month as a card with its four main figures; the
 * card opens the month's detail, which has all of them.
 */
export function MonthCards({
	clinic,
	statement,
	columns,
}: {
	clinic: string;
	statement: YearlyStatement;
	columns: StatementColumn[];
}) {
	return (
		<div className="flex flex-col gap-4">
			<section
				aria-label={`Total de ${statement.year}`}
				className="rounded-lg border p-3"
			>
				<h2 className="mb-1 font-medium">Total de {statement.year}</h2>
				<FigureList columns={columns} row={statement.totals} />
			</section>
			<section aria-label="Meses">
				<h2 className="mb-2 font-medium">Mês a mês</h2>
				<ul className="flex flex-col gap-2">
					{statement.months.map((month) => (
						<MonthCard key={month.month} clinic={clinic} month={month} />
					))}
				</ul>
			</section>
		</div>
	);
}
