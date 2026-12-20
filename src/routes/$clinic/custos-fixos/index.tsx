import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "../../../components/empty-state.tsx";
import { monthName } from "../../../components/month-labels.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Section } from "../../../components/section.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { WideOrStacked } from "../../../components/wide-table.tsx";
import { YearPicker } from "../../../components/year-picker.tsx";
import { type YearMonth, yearOf } from "../../../core/domain/dates.ts";
import type {
	FixedCostRow,
	FixedCostYear,
} from "../../../core/use-cases/fixed-costs.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getFixedCosts } from "../../../server/fixed-costs.functions.ts";
import { useFixedCostDialogs } from "./-cost-dialogs.tsx";
import { CostGrid } from "./-cost-grid.tsx";
import { itemDetail, monthToShow, periodReaches } from "./-cost-labels.ts";
import { type FixedCostsSearch, fixedCostsSearch, yearToLoad } from "./-cost-search.ts";
import { MonthList } from "./-month-list.tsx";

export const Route = createFileRoute("/$clinic/custos-fixos/")({
	validateSearch: fixedCostsSearch,
	loaderDeps: ({ search }) => ({ year: yearToLoad(search) }),
	loader: ({ params, deps }) =>
		getFixedCosts({ data: { clinicSlug: params.clinic, input: deps } }),
	head: ({ match }) => clinicHead("Custos fixos", match.context),
	component: FixedCosts,
});

function FixedCosts() {
	const year = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const [picked, setPicked] = useState<YearMonth | null>(null);
	const { shown, show } = useSearchFilters<FixedCostsSearch>(
		{ year: year.year },
		(next) =>
			navigate({
				to: "/$clinic/custos-fixos",
				params: { clinic },
				search: next,
				replace: true,
			}),
	);
	const dialogs = useFixedCostDialogs({
		clinic,
		months: year.months,
		currentMonth: year.currentMonth,
		categories: year.categories,
	});
	const inYear = year.items.filter((item) => item.inYear);
	const outside = year.items.filter((item) => !item.inYear);
	const month = monthToShow(year, picked, search.month);

	/** A month of this year is a local choice; one of another year loads that year. */
	function showMonth(next: YearMonth) {
		if (year.months.includes(next)) return setPicked(next);
		setPicked(null);
		show({ year: undefined, month: next });
	}

	return (
		<section className="flex flex-col gap-4">
			<PageHeader
				title="Custos fixos"
				description="Despesas que se repetem todo mês. Entram no lucro líquido do Resumo."
			>
				<Button size="sm" onClick={dialogs.add}>
					<Plus aria-hidden="true" />
					Novo custo
				</Button>
			</PageHeader>
			<YearPicker
				year={shown.year ?? year.year}
				currentYear={yearOf(year.currentMonth)}
				onChange={(next) => show({ year: next, month: undefined })}
			/>
			{inYear.length === 0 ? (
				<EmptyState
					title={
						year.items.length === 0
							? "Nenhum custo fixo cadastrado."
							: `Nenhum custo fixo com valor em ${year.year}.`
					}
				>
					Cadastre aluguel, salários, internet e o que mais se repete todo mês.
				</EmptyState>
			) : (
				// The grid is wider than the page column: it takes the margins.
				<WideOrStacked
					breakout
					stacked={
						<MonthList
							year={year}
							items={inYear}
							month={month}
							onMonthChange={showMonth}
							onEdit={dialogs.edit}
							onEditMonth={dialogs.editMonth}
						/>
					}
					wide={
						<CostGrid
							year={year}
							items={inYear}
							onEdit={dialogs.edit}
							onEditMonth={dialogs.editMonth}
						/>
					}
				/>
			)}
			<OutsideYear
				year={year}
				items={outside}
				month={month}
				onEdit={dialogs.edit}
				onEditMonth={dialogs.editMonth}
			/>
			{dialogs.dialogs}
		</section>
	);
}

/**
 * Items with no amount in the year shown, standard or typed: they are not rows
 * of dashes in the grid. One whose period reaches the year only lacks an
 * amount, so it offers to type the month's.
 */
function OutsideYear({
	year,
	items,
	month,
	onEdit,
	onEditMonth,
}: {
	year: FixedCostYear;
	items: FixedCostRow[];
	month: YearMonth;
	onEdit: (item: FixedCostRow) => void;
	onEditMonth: (item: FixedCostRow, month: YearMonth) => void;
}) {
	if (items.length === 0) return null;
	const title = `Sem valor em ${year.year}`;
	return (
		<Section
			title={title}
			note="Itens que não contam em nenhum mês deste ano: fora do período, ou sem valor padrão e sem valor digitado."
		>
			<ul className="divide-y rounded-lg border text-sm">
				{items.map((item) => (
					<li
						key={item.id}
						className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-1"
					>
						<span className="min-w-0 break-words">
							{item.description}{" "}
							<span className="text-muted-foreground">({itemDetail(item)})</span>
						</span>
						<span className="ml-auto flex shrink-0 items-center">
							{periodReaches(item, year.months) ? (
								<Button
									variant="outline"
									size="sm"
									onClick={() => onEditMonth(item, month)}
								>
									Digitar valor de {monthName(month).toLowerCase()}
								</Button>
							) : null}
							<Button
								variant="ghost"
								size="icon"
								className="size-10"
								aria-label={`Editar ${item.description} (${itemDetail(item)})`}
								onClick={() => onEdit(item)}
							>
								<Pencil aria-hidden="true" />
							</Button>
						</span>
					</li>
				))}
			</ul>
		</Section>
	);
}
