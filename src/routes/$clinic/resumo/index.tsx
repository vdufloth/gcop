import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { yearFromSearch } from "../../../components/month-labels.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { YearPicker } from "../../../components/year-picker.tsx";
import { getYearStatement } from "../../../server/summaries.functions.ts";
import { statementColumns } from "./-columns.ts";
import { MonthCards } from "./-month-cards.tsx";
import { YearTable } from "./-year-table.tsx";

interface StatementSearch {
	year?: number;
}

export const Route = createFileRoute("/$clinic/resumo/")({
	validateSearch: (search: Record<string, unknown>): StatementSearch => ({
		year: yearFromSearch(search),
	}),
	loaderDeps: ({ search }) => ({ year: search.year }),
	loader: ({ params, deps }) =>
		getYearStatement({ data: { clinicSlug: params.clinic, input: deps } }),
	component: YearStatement,
});

function YearStatement() {
	const statement = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const navigate = useNavigate();
	const { shown, show } = useSearchFilters<StatementSearch>(
		{ year: statement.year },
		(next) =>
			navigate({
				to: "/$clinic/resumo",
				params: { clinic },
				search: next,
				replace: true,
			}),
	);
	const columns = statementColumns(statement.partners);

	return (
		<section className="flex flex-col gap-4">
			<PageHeader
				title="Resumo"
				description="Demonstrativo do ano, mês a mês. Abra um mês para ver de onde vem cada número."
			/>
			<YearPicker
				year={shown.year ?? statement.year}
				currentYear={Number(statement.currentMonth.slice(0, 4))}
				onChange={(year) => show({ year })}
			/>
			<div className="lg:hidden">
				<MonthCards clinic={clinic} statement={statement} columns={columns} />
			</div>
			{/* The table is wider than the page column: on wide screens it takes the margins. */}
			<div className="hidden lg:block xl:-mx-28">
				<YearTable clinic={clinic} statement={statement} columns={columns} />
			</div>
		</section>
	);
}
