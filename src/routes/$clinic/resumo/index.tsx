import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { yearFromSearch } from "../../../components/month-labels.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { WideOrStacked } from "../../../components/wide-table.tsx";
import { YearPicker } from "../../../components/year-picker.tsx";
import { yearOf } from "../../../core/domain/dates.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getYearStatement } from "../../../server/summaries.functions.ts";
import { hasOverpayment, statementColumns } from "./-columns.ts";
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
	head: ({ match }) => clinicHead("Resumo", match),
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
	const columns = statementColumns(statement.partners, {
		overpaid: hasOverpayment(statement),
	});

	return (
		<section className="flex flex-col gap-4">
			<PageHeader
				title="Resumo"
				description="Demonstrativo do ano, mês a mês. Abra um mês para ver de onde vem cada número."
			/>
			<YearPicker
				year={shown.year ?? statement.year}
				currentYear={yearOf(statement.currentMonth)}
				onChange={(year) => show({ year })}
			/>
			{/* The table is wider than the page column: it takes the margins. */}
			<WideOrStacked
				breakout
				stacked={<MonthCards clinic={clinic} statement={statement} columns={columns} />}
				wide={<YearTable clinic={clinic} statement={statement} columns={columns} />}
			/>
		</section>
	);
}
