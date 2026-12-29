import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { monthName } from "../../../components/month-labels.ts";
import { StatCards } from "../../../components/stat-cards.tsx";
import type { YearMonth } from "../../../core/domain/dates.ts";
import { type Cents, formatBRL } from "../../../core/domain/money.ts";
import type { CashFlowYear } from "../../../core/use-cases/cash-flow.ts";
import { RowLabel } from "./-cash-flow-grid.tsx";
import {
	type DisplayRow,
	hasReceivable,
	nextYearNote,
	RECEIVABLE_NOTE,
	transfersNote,
} from "./-cash-flow-rows.ts";

const LINE_LOOK: Record<DisplayRow["style"], string> = {
	section: "bg-muted text-xs font-semibold text-muted-foreground",
	group: "font-medium",
	item: "text-muted-foreground",
	total: "bg-muted/30 font-medium",
	balance: "bg-muted/50 font-semibold",
	note: "italic text-muted-foreground",
};

/**
 * Phones and tablets: twelve columns do not fit, so one month at a time, with
 * its entradas, saídas and saldo on top and the lines of the cash flow under.
 */
export function CashFlowMonth({
	clinic,
	flow,
	rows,
	month,
	viewSwitch,
	onToggle,
}: {
	clinic: string;
	flow: CashFlowYear;
	rows: DisplayRow[];
	month: YearMonth;
	/** "Por grupo" or "Geral", over the lines it changes. */
	viewSwitch: ReactNode;
	onToggle: (key: string) => void;
}) {
	const at = Math.max(0, flow.months.indexOf(month));
	const forecast = flow.forecast[at] === true;
	const value = (cells: number[] | null) => cells?.[at] ?? 0;
	const notes = [
		transfersNote(flow),
		nextYearNote(flow),
		hasReceivable(flow) ? RECEIVABLE_NOTE : null,
	].filter((note) => note !== null);
	return (
		<div className="flex flex-col gap-4">
			{forecast ? (
				<p role="note" className="rounded-lg border border-dashed p-3 text-sm">
					<span className="font-medium">Previsão.</span> As despesas aparecem pelo
					vencimento; as entradas, conforme os recebimentos.
				</p>
			) : null}
			<StatCards
				cards={[
					{ label: "Entradas", valueCents: value(flow.inflows.cells) },
					{ label: "Saídas", valueCents: value(flow.outflows.cells) },
					{
						label: "Saldo do mês",
						valueCents: value(flow.balance.cells),
						redBelowZero: !forecast,
					},
					{
						label: "Acumulado no ano",
						valueCents: flow.cumulative[at] ?? 0,
						redBelowZero: !forecast,
					},
				]}
			/>
			{viewSwitch}
			<ul
				aria-label={`Fluxo de caixa de ${monthName(month)}`}
				className="divide-y rounded-lg border bg-card text-sm [&>li:first-child]:rounded-t-lg"
			>
				{rows.map((row) => (
					<li key={row.key} className={LINE_LOOK[row.style]}>
						<Line
							clinic={clinic}
							row={row}
							month={month}
							cents={row.cells ? value(row.cells) : null}
							forecast={forecast}
							onToggle={onToggle}
						/>
					</li>
				))}
			</ul>
			{notes.map((note) => (
				<p key={note} className="text-xs text-muted-foreground">
					{note}
				</p>
			))}
		</div>
	);
}

const LINE = "flex items-center justify-between gap-3 px-4 py-2";

/**
 * A line of the month. A category with an amount is a link as a whole, to its
 * expenses; the others only show theirs.
 */
function Line({
	clinic,
	row,
	month,
	cents,
	forecast,
	onToggle,
}: {
	clinic: string;
	row: DisplayRow;
	month: YearMonth;
	/** Null on a section's title. */
	cents: Cents | null;
	forecast: boolean;
	onToggle: (key: string) => void;
}) {
	const label = (
		<span className="min-w-0 flex-1 break-words">
			<RowLabel row={row} onToggle={onToggle} />
		</span>
	);
	if (cents === null) return <div className={LINE}>{label}</div>;
	if (!row.categoryId || cents === 0) {
		const isRed = cents < 0 && !forecast;
		return (
			<div className={LINE}>
				{label}
				<span
					className={`shrink-0 tabular-nums ${isRed ? "text-urgency-overdue" : ""}`}
				>
					{cents === 0 ? "—" : formatBRL(cents)}
				</span>
			</div>
		);
	}
	return (
		<Link
			to="/$clinic/despesas"
			params={{ clinic }}
			search={{ month, category: row.categoryId, basis: "cash" }}
			className={`${LINE} min-h-11 hover:bg-accent`}
		>
			{label}
			<span className="shrink-0 tabular-nums underline underline-offset-4">
				{formatBRL(cents)}
			</span>
			<span className="sr-only">Ver as despesas</span>
		</Link>
	);
}
