import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ExtendSeries } from "../../../components/extend-series.tsx";
import { yearFromSearch } from "../../../components/month-labels.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { PrintButton } from "../../../components/paper.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { WideOrStacked } from "../../../components/wide-table.tsx";
import { YearPicker } from "../../../components/year-picker.tsx";
import { yearOf } from "../../../core/domain/dates.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getYearStatement } from "../../../server/summaries.functions.ts";
import { hasOverpayment, statementColumns } from "./-columns.ts";
import { MonthCards } from "./-month-cards.tsx";
import { YearGrid } from "./-year-grid.tsx";
import { YearPaper } from "./-year-paper.tsx";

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
	head: ({ match }) => clinicHead("Resumo mensal", match),
	staticData: { widePanel: true },
	component: YearStatement,
});

function YearStatement() {
	const statement = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const options = useClinicOptions();
	const navigate = useNavigate();
	const { shown, show } = useSearchFilters<StatementSearch>(
		{ year: statement.year },
		(next, how) =>
			navigate({
				to: "/$clinic/resumo",
				params: { clinic },
				search: next,
				...how,
			}),
		{ steps: ["year"] },
	);
	const columns = statementColumns(statement.partners, {
		overpaid: hasOverpayment(statement),
	});

	return (
		<>
			<section className="flex flex-col gap-4 print:hidden">
				<PageHeader
					title="Resumo mensal"
					description="Faturamento, recebido, em aberto e lucro líquido de cada mês do ano. Abra um mês para ver de onde vem cada número."
				>
					<PrintButton />
				</PageHeader>
				<YearPicker
					year={shown.year ?? statement.year}
					currentYear={yearOf(statement.currentMonth)}
					onChange={(year) => show({ year })}
				/>
				<ExtendSeries
					clinic={clinic}
					missing={statement.missingRecurring}
					period="deste ano"
				/>
				<WideOrStacked
					stacked={
						<MonthCards clinic={clinic} statement={statement} columns={columns} />
					}
					wide={<YearGrid clinic={clinic} statement={statement} columns={columns} />}
				/>
			</section>
			<YearPaper statement={statement} columns={columns} today={options.today} />
		</>
	);
}
