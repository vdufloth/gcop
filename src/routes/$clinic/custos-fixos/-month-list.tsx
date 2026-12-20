import { Pencil } from "lucide-react";
import { monthName } from "../../../components/month-labels.ts";
import { MONTH_RANGE } from "../../../components/month-search.ts";
import { OptionSelect } from "../../../components/option-select.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { StepSwitcher } from "../../../components/step-switcher.tsx";
import { Badge } from "../../../components/ui/badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { addMonths, type YearMonth } from "../../../core/domain/dates.ts";
import type { FixedCostCell } from "../../../core/domain/fixed-cost.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import type {
	FixedCostRow,
	FixedCostYear,
} from "../../../core/use-cases/fixed-costs.ts";
import { itemDetail } from "./-cost-labels.ts";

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
						{itemDetail(item)}
					</span>
				</span>
				<span className="flex shrink-0 flex-col items-end gap-0.5">
					<MonthAmount cell={cell} />
				</span>
			</button>
			<Button
				variant="ghost"
				size="icon"
				className="my-auto mr-1 size-10 shrink-0"
				aria-label={`Editar ${item.description} (${itemDetail(item)})`}
				onClick={onEdit}
			>
				<Pencil aria-hidden="true" />
			</Button>
		</li>
	);
}

interface MonthListProps {
	year: FixedCostYear;
	items: FixedCostRow[];
	month: YearMonth;
	/** May be a month of another year (the arrows cross December and January). */
	onMonthChange: (month: YearMonth) => void;
	onEdit: (item: FixedCostRow) => void;
	onEditMonth: (item: FixedCostRow, month: YearMonth) => void;
}

/** The items of the list, each with the month's amount. */
function ItemLines({
	items,
	index,
	month,
	onEdit,
	onEditMonth,
}: Pick<MonthListProps, "items" | "month" | "onEdit" | "onEditMonth"> & {
	index: number;
}) {
	return (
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
	);
}

/**
 * Narrow screens: twelve columns do not fit, so one month at a time. A month
 * selector and the items that count in that month with their amount; tapping
 * an item opens the amount of the month, the pencil opens the item itself.
 * The items of the year that do not count in the month (ended, not started,
 * or the other half of an item split by a change of amount) are folded below.
 */
export function MonthList(props: MonthListProps) {
	const { year, items, month, onMonthChange } = props;
	const index = year.months.indexOf(month);
	const counts = (item: FixedCostRow) => item.cells[index]?.source !== "none";
	const counting = items.filter(counts);
	const resting = items.filter((item) => !counts(item));
	const name = monthName(month).toLowerCase();
	return (
		<div className="flex flex-col gap-4">
			<MonthOfYear months={year.months} month={month} onChange={onMonthChange} />
			<StatCards
				cards={[
					{ label: `Custos de ${name}`, valueCents: year.monthTotals[index] ?? 0 },
					{ label: `Total de ${year.year}`, valueCents: year.totalCents },
				]}
			/>
			{counting.length === 0 ? (
				<p className="text-sm text-muted-foreground">Nenhum custo conta em {name}.</p>
			) : (
				<ItemLines {...props} items={counting} index={index} />
			)}
			{resting.length === 0 ? null : (
				<details>
					<summary className="min-h-10 cursor-pointer py-2 text-sm">
						Não contam em {name} ({resting.length})
					</summary>
					<ItemLines {...props} items={resting} index={index} />
				</details>
			)}
			<p className="text-xs text-muted-foreground">
				Toque em um item para digitar o valor deste mês; o lápis edita o item
				(descrição, valor padrão, período).
			</p>
		</div>
	);
}
