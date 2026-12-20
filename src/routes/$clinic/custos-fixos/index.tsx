import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "../../../components/empty-state.tsx";
import { yearFromSearch } from "../../../components/month-labels.ts";
import { monthFromSearch } from "../../../components/month-search.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { YearPicker } from "../../../components/year-picker.tsx";
import type { YearMonth } from "../../../core/domain/dates.ts";
import type { FixedCostRow } from "../../../core/use-cases/fixed-costs.ts";
import { getFixedCosts } from "../../../server/fixed-costs.functions.ts";
import { useFixedCostDialogs } from "./-cost-dialogs.tsx";
import { CostGrid } from "./-cost-grid.tsx";
import { monthToShow, periodText } from "./-cost-labels.ts";
import { MonthList } from "./-month-list.tsx";

interface FixedCostsSearch {
	year?: number;
	/** The month the phone layout opens on (the link from the month statement). */
	month?: YearMonth;
}

export const Route = createFileRoute("/$clinic/custos-fixos/")({
	validateSearch: (search: Record<string, unknown>): FixedCostsSearch => ({
		year: yearFromSearch(search),
		month: monthFromSearch(search),
	}),
	// A link that names only the month opens that month's year.
	loaderDeps: ({ search }) => ({
		year: search.year ?? yearFromSearch({ year: search.month?.slice(0, 4) }),
	}),
	loader: ({ params, deps }) =>
		getFixedCosts({ data: { clinicSlug: params.clinic, input: deps } }),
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
				currentYear={Number(year.currentMonth.slice(0, 4))}
				onChange={(next) => show({ year: next, month: undefined })}
			/>
			{inYear.length === 0 ? (
				<EmptyState
					title={
						year.items.length === 0
							? "Nenhum custo fixo cadastrado."
							: `Nenhum custo fixo em ${year.year}.`
					}
				>
					Cadastre aluguel, salários, internet e o que mais se repete todo mês.
				</EmptyState>
			) : (
				<>
					<div className="lg:hidden">
						<MonthList
							year={year}
							items={inYear}
							month={monthToShow(year, picked, search.month)}
							onMonthChange={setPicked}
							onEdit={dialogs.edit}
							onEditMonth={dialogs.editMonth}
						/>
					</div>
					{/* The grid is wider than the page column: on wide screens it takes the margins. */}
					<div className="hidden lg:block xl:-mx-28">
						<CostGrid
							year={year}
							items={inYear}
							onEdit={dialogs.edit}
							onEditMonth={dialogs.editMonth}
						/>
					</div>
				</>
			)}
			<OutsideYear year={year.year} items={outside} onEdit={dialogs.edit} />
			{dialogs.dialogs}
		</section>
	);
}

/** Items that neither count nor have a typed amount in the year shown. */
function OutsideYear({
	year,
	items,
	onEdit,
}: {
	year: number;
	items: FixedCostRow[];
	onEdit: (item: FixedCostRow) => void;
}) {
	if (items.length === 0) return null;
	return (
		<section aria-label={`Fora de ${year}`}>
			<h2 className="mb-2 text-sm font-medium">Fora de {year}</h2>
			<ul className="divide-y rounded-lg border text-sm">
				{items.map((item) => (
					<li
						key={item.id}
						className="flex items-center justify-between gap-3 px-4 py-1"
					>
						<span className="min-w-0 break-words">
							{item.description}{" "}
							<span className="text-muted-foreground">({periodText(item)})</span>
						</span>
						<Button
							variant="ghost"
							size="icon"
							className="shrink-0"
							aria-label={`Editar ${item.description}`}
							onClick={() => onEdit(item)}
						>
							<Pencil aria-hidden="true" />
						</Button>
					</li>
				))}
			</ul>
		</section>
	);
}
