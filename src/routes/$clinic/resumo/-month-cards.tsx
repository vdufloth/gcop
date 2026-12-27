import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { overpaidNote } from "../../../components/appointment-list.tsx";
import { monthName } from "../../../components/month-labels.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type { MonthlySummary, SummaryTotals } from "../../../core/domain/summary.ts";
import { counted } from "../../../core/domain/text.ts";
import type {
	StatementMonth,
	YearlyStatement,
} from "../../../core/use-cases/summaries.ts";
import {
	isQuietMonth,
	monthCardGroups,
	type StatementColumn,
	totalsLabel,
} from "./-columns.ts";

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
	{ label: "Faturamento", value: (month) => month.invoicedCents },
	{ label: "Recebido", value: (month) => month.receivedCents },
	{ label: "Em aberto", value: (month) => month.openCents },
	{ label: "Lucro líquido", value: (month) => month.netProfitCents },
];

function cardNote(month: StatementMonth): string {
	if (isQuietMonth(month))
		return month.forecast ? "previsão · sem movimento" : "sem movimento";
	const appointments = counted(month.appointmentCount, "atendimento", "atendimentos");
	return month.forecast ? `previsão · ${appointments}` : appointments;
}

/**
 * The four main figures; a forecast is muted and never red (nothing was lost
 * yet). An overpayment is noted under them, as on the month's own cards.
 */
function Headlines({ month }: { month: StatementMonth }) {
	const overpaid = overpaidNote(month.overpaidCents);
	return (
		<>
			<dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
				{HEADLINES.map((headline) => (
					<div key={headline.label} className="min-w-0">
						<dt className="text-xs text-muted-foreground">{headline.label}</dt>
						<dd
							className={`text-sm font-medium whitespace-nowrap tabular-nums ${
								headline.value(month) < 0 && !month.forecast ? "text-destructive" : ""
							}`}
						>
							{formatBRL(headline.value(month))}
						</dd>
					</div>
				))}
			</dl>
			{overpaid ? (
				<p className="mt-2 text-xs text-muted-foreground first-letter:uppercase">
					{overpaid}
				</p>
			) : null}
		</>
	);
}

function MonthCard({ clinic, month }: { clinic: string; month: StatementMonth }) {
	return (
		<li>
			<Link
				to="/$clinic/resumo/$month"
				params={{ clinic, month: month.month }}
				preload={false}
				data-forecast={month.forecast || undefined}
				className={`block rounded-lg border p-3 hover:bg-accent ${
					month.forecast ? "border-dashed text-muted-foreground" : ""
				}`}
			>
				<div className="flex items-center justify-between gap-2">
					<h3 className="font-medium">{monthName(month.month)}</h3>
					<span className="flex items-center gap-1 text-xs text-muted-foreground">
						{cardNote(month)}
						<ChevronRight aria-hidden="true" className="size-4" />
					</span>
				</div>
				{isQuietMonth(month) ? null : <Headlines month={month} />}
			</Link>
		</li>
	);
}

function MonthGroup({
	title,
	note,
	clinic,
	months,
}: {
	title: string;
	note?: string;
	clinic: string;
	months: StatementMonth[];
}) {
	if (months.length === 0) return null;
	return (
		<section aria-label={title}>
			<h2 className="font-medium">{title}</h2>
			{note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
			<ul className="mt-2 flex flex-col gap-2">
				{months.map((month) => (
					<MonthCard key={month.month} clinic={clinic} month={month} />
				))}
			</ul>
		</section>
	);
}

/** The totals of what has happened, or why a year that has not started has none. */
function YearTotals({
	statement,
	columns,
}: {
	statement: YearlyStatement;
	columns: StatementColumn[];
}) {
	const title = `Total de ${totalsLabel(statement)}`;
	return (
		<section aria-label={title} className="rounded-lg border p-3">
			<h2 className="mb-1 font-medium">{title}</h2>
			{statement.totals ? (
				<FigureList columns={columns} row={statement.totals} />
			) : (
				<p className="text-sm text-muted-foreground">
					O ano ainda não começou: não há total realizado, só a previsão de cada mês.
				</p>
			)}
		</section>
	);
}

/**
 * Narrow screens: the wide table does not fit, so the totals of what has
 * happened come as a list with every column and each month as a card with its
 * four main figures; the card opens the month's detail, which has all of
 * them. In the running year the current month comes first, and the months
 * still ahead are listed apart as forecasts.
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
	const groups = monthCardGroups(statement);
	return (
		<div className="flex flex-col gap-4">
			<YearTotals statement={statement} columns={columns} />
			<MonthGroup title="Mês a mês" clinic={clinic} months={groups.realized} />
			<MonthGroup
				title="Previsão"
				note="Meses que ainda não chegaram: as despesas já registradas contam, o resto aparece conforme os atendimentos. Ficam fora do total."
				clinic={clinic}
				months={groups.forecast}
			/>
		</div>
	);
}
