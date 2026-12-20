import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { monthName } from "../../../components/month-labels.ts";
import { OptionSelect } from "../../../components/option-select.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { Badge } from "../../../components/ui/badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import type { YearMonth } from "../../../core/domain/dates.ts";
import type { FixedCostCell } from "../../../core/domain/fixed-cost.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type {
	FixedCostRow,
	FixedCostYear,
} from "../../../core/use-cases/fixed-costs.ts";
import { periodText } from "./-cost-labels.ts";

/** Previous month, the twelve months of the year in a select, next month. */
function MonthOfYear({
	months,
	month,
	onChange,
}: {
	months: YearMonth[];
	month: YearMonth;
	onChange: (month: YearMonth) => void;
}) {
	const index = months.indexOf(month);
	const step = (count: number) => {
		const next = months[index + count];
		if (next) onChange(next);
	};
	return (
		<div className="flex items-center gap-2">
			<Button
				variant="outline"
				size="icon"
				aria-label="Mês anterior"
				disabled={index <= 0}
				onClick={() => step(-1)}
			>
				<ChevronLeft aria-hidden="true" />
			</Button>
			<div className="min-w-0 flex-1">
				<OptionSelect
					aria-label="Mês"
					value={month}
					options={months.map((each) => ({ value: each, label: monthName(each) }))}
					onChange={(event) => onChange(event.currentTarget.value)}
				/>
			</div>
			<Button
				variant="outline"
				size="icon"
				aria-label="Próximo mês"
				disabled={index >= months.length - 1}
				onClick={() => step(1)}
			>
				<ChevronRight aria-hidden="true" />
			</Button>
		</div>
	);
}

function MonthAmount({ cell }: { cell: FixedCostCell }) {
	if (cell.source === "none") {
		return <span className="text-sm text-muted-foreground">não conta</span>;
	}
	return (
		<>
			<span className="font-medium whitespace-nowrap tabular-nums">
				{formatBRL(cell.amountCents)}
			</span>
			{cell.source === "override" ? (
				<Badge variant="secondary">valor do mês</Badge>
			) : (
				<span className="text-xs text-muted-foreground">padrão</span>
			)}
		</>
	);
}

function ItemLine({
	item,
	cell,
	onEdit,
	onEditMonth,
}: {
	item: FixedCostRow;
	cell: FixedCostCell;
	onEdit: () => void;
	onEditMonth: () => void;
}) {
	return (
		<li className="flex items-stretch">
			<button
				type="button"
				className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pr-1 pl-4 text-left hover:bg-accent"
				onClick={onEditMonth}
			>
				<span className="min-w-0">
					<span className="block font-medium break-words">{item.description}</span>
					<span className="block text-xs break-words text-muted-foreground">
						{item.category ? `${item.category} · ` : ""}
						{periodText(item)}
					</span>
				</span>
				<span className="flex shrink-0 flex-col items-end gap-0.5">
					<MonthAmount cell={cell} />
				</span>
			</button>
			<Button
				variant="ghost"
				size="icon"
				className="my-auto mr-1 shrink-0"
				aria-label={`Editar ${item.description}`}
				onClick={onEdit}
			>
				<Pencil aria-hidden="true" />
			</Button>
		</li>
	);
}

/**
 * Phones: twelve columns do not fit, so one month at a time. A month selector
 * and the items with that month's amount; tapping an item opens the amount of
 * the month, the pencil opens the item itself.
 */
export function MonthList({
	year,
	items,
	month,
	onMonthChange,
	onEdit,
	onEditMonth,
}: {
	year: FixedCostYear;
	items: FixedCostRow[];
	month: YearMonth;
	onMonthChange: (month: YearMonth) => void;
	onEdit: (item: FixedCostRow) => void;
	onEditMonth: (item: FixedCostRow, month: YearMonth) => void;
}) {
	const index = year.months.indexOf(month);
	return (
		<div className="flex flex-col gap-4">
			<MonthOfYear months={year.months} month={month} onChange={onMonthChange} />
			<StatCards
				cards={[
					{
						label: `Custos de ${monthName(month).toLowerCase()}`,
						valueCents: year.monthTotals[index] ?? 0,
					},
					{ label: `Total de ${year.year}`, valueCents: year.totalCents },
				]}
			/>
			<ul className="divide-y rounded-lg border">
				{items.map((item) => (
					<ItemLine
						key={item.id}
						item={item}
						cell={item.cells[index] as FixedCostCell}
						onEdit={() => onEdit(item)}
						onEditMonth={() => onEditMonth(item, month)}
					/>
				))}
			</ul>
			<p className="text-xs text-muted-foreground">
				Toque em um item para digitar o valor deste mês; o lápis edita o item
				(descrição, valor padrão, período).
			</p>
		</div>
	);
}
