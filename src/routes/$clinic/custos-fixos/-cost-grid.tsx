import { Pencil } from "lucide-react";
import { useId } from "react";
import { shortMonth } from "../../../components/month-labels.ts";
import { Button } from "../../../components/ui/button.tsx";
import { STICKY_FIRST, WideTableFrame } from "../../../components/wide-table.tsx";
import { formatMonth, type YearMonth } from "../../../core/domain/dates.ts";
import type { FixedCostCell } from "../../../core/domain/fixed-cost.ts";
import { type Cents, formatAmount } from "../../../core/domain/money.ts";
import type {
	FixedCostRow,
	FixedCostYear,
} from "../../../core/use-cases/fixed-costs.ts";
import { cellLabel, itemDetail } from "./-cost-labels.ts";

const stickyFirst = STICKY_FIRST;

/**
 * An amount of the grid, without "R$" (the caption says it): a typed amount is
 * bold and underlined, the standard one is plain, a month that does not count
 * is a dash.
 */
export function CellAmount({ cell }: { cell: FixedCostCell }) {
	if (cell.source === "none") {
		return <span className="text-muted-foreground">—</span>;
	}
	if (cell.source === "default") return <span>{formatAmount(cell.amountCents)}</span>;
	return (
		<span className="font-semibold underline decoration-dotted underline-offset-4">
			{formatAmount(cell.amountCents)}
		</span>
	);
}

function TotalCell({ cents }: { cents: Cents }) {
	return (
		<td className="px-2 py-2 text-right font-medium whitespace-nowrap">
			{formatAmount(cents)}
		</td>
	);
}

function ItemRow({
	item,
	months,
	onEdit,
	onEditMonth,
}: {
	item: FixedCostRow;
	months: YearMonth[];
	onEdit: (item: FixedCostRow) => void;
	onEditMonth: (item: FixedCostRow, month: YearMonth) => void;
}) {
	return (
		<tr className="border-b">
			<th
				scope="row"
				className={`${stickyFirst} max-w-56 min-w-44 py-1 pr-2 pl-3 font-normal`}
			>
				<div className="flex items-center justify-between gap-1">
					<div className="min-w-0">
						<p className="text-sm font-medium break-words">{item.description}</p>
						<p className="break-words text-muted-foreground">{itemDetail(item)}</p>
					</div>
					<Button
						variant="ghost"
						size="icon"
						className="shrink-0"
						aria-label={`Editar ${item.description} (${itemDetail(item)})`}
						onClick={() => onEdit(item)}
					>
						<Pencil aria-hidden="true" />
					</Button>
				</div>
			</th>
			{months.map((month, index) => {
				const cell = item.cells[index] as FixedCostCell;
				return (
					<td key={month} className="p-0 text-right">
						<button
							type="button"
							className="w-full px-2 py-3 text-right whitespace-nowrap hover:bg-accent"
							aria-label={`${item.description}, ${formatMonth(month)}: ${cellLabel(cell)}. Alterar`}
							onClick={() => onEditMonth(item, month)}
						>
							<CellAmount cell={cell} />
						</button>
					</td>
				);
			})}
			<TotalCell cents={item.totalCents} />
		</tr>
	);
}

/**
 * Wide screens: the year as a grid, one row per item and one column per month,
 * with the totals per item (last column) and per month (last row). Every cell
 * is a button that opens that month's amount. An item split by a change of
 * standard amount is two rows, one under the other, each with its period and
 * amount under the name.
 */
export function CostGrid({
	year,
	items,
	onEdit,
	onEditMonth,
}: {
	year: FixedCostYear;
	items: FixedCostRow[];
	onEdit: (item: FixedCostRow) => void;
	onEditMonth: (item: FixedCostRow, month: YearMonth) => void;
}) {
	const legendId = useId();
	return (
		<WideTableFrame>
			{/* A short name for the table; the legend (under it) is its description. */}
			<table
				className="w-full border-collapse text-xs tabular-nums"
				aria-describedby={legendId}
			>
				<caption className="sr-only">Custos fixos de {year.year}</caption>

				<thead>
					<tr className="border-b text-muted-foreground">
						<th scope="col" className={`${stickyFirst} px-3 py-2 font-medium`}>
							Item
						</th>
						{year.months.map((month) => (
							<th key={month} scope="col" className="px-2 py-2 text-right font-medium">
								<abbr title={formatMonth(month)} className="no-underline">
									{shortMonth(month)}
								</abbr>
							</th>
						))}
						<th scope="col" className="px-2 py-2 text-right font-medium">
							Total
						</th>
					</tr>
				</thead>
				<tbody>
					{items.map((item) => (
						<ItemRow
							key={item.id}
							item={item}
							months={year.months}
							onEdit={onEdit}
							onEditMonth={onEditMonth}
						/>
					))}
				</tbody>
				<tfoot>
					<tr className="bg-muted/50 font-medium">
						<th scope="row" className={`${stickyFirst} bg-muted px-3 py-2`}>
							Total do mês
						</th>
						{year.months.map((month, index) => (
							<TotalCell key={month} cents={year.monthTotals[index] ?? 0} />
						))}
						<TotalCell cents={year.totalCents} />
					</tr>
				</tfoot>
			</table>
			<p id={legendId} className="px-3 py-2 text-xs text-muted-foreground">
				Valores em R$. <span className="text-foreground">Normal</span>: valor padrão.{" "}
				<span className="font-semibold text-foreground underline decoration-dotted underline-offset-4">
					Sublinhado
				</span>
				: valor digitado para o mês. —: não conta. Clique em um valor para alterar.
			</p>
		</WideTableFrame>
	);
}
