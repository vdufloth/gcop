import { Link } from "@tanstack/react-router";
import { monthName } from "../../../components/month-labels.ts";
import { MONTH_RANGE } from "../../../components/month-search.ts";
import { OptionSelect } from "../../../components/option-select.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { StepSwitcher } from "../../../components/step-switcher.tsx";
import { addMonths, type YearMonth } from "../../../core/domain/dates.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type { CashFlowYear } from "../../../core/use-cases/cash-flow.ts";
import { RowLabel } from "./-cash-flow-grid.tsx";
import type { DisplayRow } from "./-cash-flow-rows.ts";

/**
 * Previous month, the twelve months of the year in a select, next month. The
 * arrows go on into the neighbouring year (December → January).
 */
function MonthOfYear({
	months,
	month,
	onChange,
}: {
	months: YearMonth[];
	month: YearMonth;
	onChange: (month: YearMonth) => void;
}) {
	return (
		<StepSwitcher
			unit="Mês"
			labelClassName="min-w-0 flex-1"
			label={
				<OptionSelect
					aria-label="Mês"
					value={month}
					options={months.map((each) => ({ value: each, label: monthName(each) }))}
					onChange={(event) => onChange(event.currentTarget.value)}
				/>
			}
			canStepBack={month > MONTH_RANGE.first}
			canStepForward={month < MONTH_RANGE.last}
			onStep={(count) => onChange(addMonths(month, count))}
		/>
	);
}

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
	onMonthChange,
	onToggle,
}: {
	clinic: string;
	flow: CashFlowYear;
	rows: DisplayRow[];
	month: YearMonth;
	onMonthChange: (month: YearMonth) => void;
	onToggle: (key: string) => void;
}) {
	const at = Math.max(0, flow.months.indexOf(month));
	const value = (cells: number[] | null) => cells?.[at] ?? 0;
	return (
		<div className="flex flex-col gap-4">
			<MonthOfYear months={flow.months} month={month} onChange={onMonthChange} />
			{flow.forecast[at] ? (
				<p role="note" className="rounded-lg border border-dashed p-3 text-sm">
					<span className="font-medium">Previsão.</span> As despesas aparecem pelo
					vencimento; as entradas, conforme os recebimentos.
				</p>
			) : null}
			<StatCards
				cards={[
					{ label: "Entradas", valueCents: value(flow.inflows.cells) },
					{ label: "Saídas", valueCents: value(flow.outflows.cells) },
					{ label: "Saldo do mês", valueCents: value(flow.balance.cells) },
					{ label: "Acumulado no ano", valueCents: flow.cumulative[at] ?? 0 },
				]}
			/>
			<ul
				aria-label={`Fluxo de caixa de ${monthName(month)}`}
				className="divide-y rounded-lg border bg-card text-sm"
			>
				{rows.map((row) => (
					<li
						key={row.key}
						className={`flex items-center justify-between gap-3 px-4 py-2 ${LINE_LOOK[row.style]}`}
					>
						<span className="min-w-0 flex-1 break-words">
							<RowLabel row={row} onToggle={onToggle} />
						</span>
						{row.cells ? (
							<LineAmount
								clinic={clinic}
								row={row}
								month={month}
								cents={value(row.cells)}
							/>
						) : null}
					</li>
				))}
			</ul>
		</div>
	);
}

function LineAmount({
	clinic,
	row,
	month,
	cents,
}: {
	clinic: string;
	row: DisplayRow;
	month: YearMonth;
	cents: number;
}) {
	const text = formatBRL(cents);
	if (!row.categoryId || cents === 0) {
		return <span className="shrink-0 tabular-nums">{text}</span>;
	}
	return (
		<Link
			to="/$clinic/despesas"
			params={{ clinic }}
			search={{ month, category: row.categoryId, basis: "cash" }}
			className="shrink-0 tabular-nums underline underline-offset-4"
			aria-label={`${row.label}: ${text}. Ver as despesas`}
		>
			{text}
		</Link>
	);
}
