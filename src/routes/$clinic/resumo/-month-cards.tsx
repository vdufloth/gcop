import { Link } from "@tanstack/react-router";
import { ChevronDown, ChevronRight } from "lucide-react";
import { type ReactNode, useId } from "react";
import { overpaidNote } from "../../../components/appointment-list.tsx";
import { monthName } from "../../../components/month-labels.ts";
import { Button } from "../../../components/ui/button.tsx";
import { useEntryState } from "../../../components/use-entry-memory.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type { MonthlySummary, SummaryTotals } from "../../../core/domain/summary.ts";
import { counted } from "../../../core/domain/text.ts";
import type {
	StatementMonth,
	YearlyStatement,
} from "../../../core/use-cases/summaries.ts";
import {
	hasOnlyExpenses,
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
		<dl className="text-sm md:grid md:grid-cols-2 md:gap-x-8 lg:grid-cols-3">
			{columns.map((column) => (
				<div
					key={column.key}
					className="flex items-baseline justify-between gap-3 border-b py-1.5 max-md:last:border-b-0"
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
	if (hasOnlyExpenses(month)) {
		return `lucro previsto ${formatBRL(month.netProfitCents)}`;
	}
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
	const isShort = isQuietMonth(month) || hasOnlyExpenses(month);
	return (
		<li>
			<Link
				to="/$clinic/resumo/$month"
				params={{ clinic, month: month.month }}
				preload={false}
				data-forecast={month.forecast || undefined}
				className={`block h-full rounded-lg border p-3 hover:bg-accent ${
					month.forecast ? "border-dashed text-muted-foreground" : ""
				}`}
			>
				<div className="flex items-center justify-between gap-2">
					<h3 className="font-medium">{monthName(month.month)}</h3>
					<span className="flex items-center gap-1 text-right text-xs text-muted-foreground">
						{cardNote(month)}
						<ChevronRight aria-hidden="true" className="size-4 shrink-0" />
					</span>
				</div>
				{isShort ? null : <Headlines month={month} />}
			</Link>
		</li>
	);
}

/** Cards of months: one column on a phone, two or three on a tablet. */
function MonthList({ clinic, months }: { clinic: string; months: StatementMonth[] }) {
	return (
		<ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
			{months.map((month) => (
				<MonthCard key={month.month} clinic={clinic} month={month} />
			))}
		</ul>
	);
}

function MonthGroup({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section aria-label={title} className="flex flex-col gap-2">
			<h2 className="font-medium">{title}</h2>
			{children}
		</section>
	);
}

/**
 * The months still ahead, folded under a button: nine of them, nearly empty,
 * would make most of the page. What asks for attention in one of them stays in
 * sight. In a year that has not started they are all there is, so they show.
 */
function ForecastMonths({
	clinic,
	months,
	foldable,
}: {
	clinic: string;
	months: StatementMonth[];
	foldable: boolean;
}) {
	// "Back" from a month finds the list as it was.
	const [opened, setOpened] = useEntryState("forecast", false);
	const listId = useId();
	const open = opened || !foldable;
	const overpaid = months.filter((month) => month.overpaidCents > 0);
	const Chevron = open ? ChevronDown : ChevronRight;
	return (
		<MonthGroup title="Previsão">
			<p className="text-sm text-muted-foreground">
				Meses que ainda não chegaram: as despesas já registradas contam, o resto aparece
				conforme os atendimentos. Ficam fora do total.
			</p>
			{open
				? null
				: overpaid.map((month) => (
						<p key={month.month} role="note" className="text-sm">
							{monthName(month.month)}: {overpaidNote(month.overpaidCents)}.
						</p>
					))}
			{foldable ? (
				<Button
					type="button"
					variant="outline"
					className="self-start"
					aria-expanded={open}
					aria-controls={listId}
					onClick={() => setOpened(!open)}
				>
					<Chevron aria-hidden="true" />
					Ver previsão ({counted(months.length, "mês", "meses")})
				</Button>
			) : null}
			<div id={listId} hidden={!open}>
				<MonthList clinic={clinic} months={months} />
			</div>
		</MonthGroup>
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
 * still ahead are listed apart as forecasts, folded.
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
			{groups.realized.length > 0 ? (
				<MonthGroup title="Mês a mês">
					<MonthList clinic={clinic} months={groups.realized} />
				</MonthGroup>
			) : null}
			{groups.forecast.length > 0 ? (
				<ForecastMonths
					clinic={clinic}
					months={groups.forecast}
					foldable={groups.realized.length > 0}
				/>
			) : null}
		</div>
	);
}
