import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BackLink } from "../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../components/clinic-not-found.tsx";
import { overpaidNote } from "../../../components/entry-list.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { formatMonth, monthOf } from "../../../core/domain/dates.ts";
import { counted } from "../../../core/domain/text.ts";
import { getMonthDetail } from "../../../server/summaries.functions.ts";
import {
	FixedCostLines,
	KindLines,
	MethodLines,
	ProcedureLines,
	ResultLines,
	TransferLines,
} from "./-month-sections.tsx";

export const Route = createFileRoute("/$clinic/resumo/$month")({
	loader: ({ params }) =>
		getMonthDetail({
			data: { clinicSlug: params.clinic, input: { month: params.month } },
		}),
	component: MonthDetail,
	notFoundComponent: ClinicNotFound,
});

function MonthDetail() {
	const statement = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const options = useClinicOptions();
	const navigate = useNavigate();
	const { summary, month } = statement;
	const { shown, show } = useSearchFilters({ month }, (next) =>
		navigate({
			to: "/$clinic/resumo/$month",
			params: { clinic, month: next.month },
			replace: true,
		}),
	);

	return (
		<section className="flex flex-col gap-4">
			<div>
				<BackLink
					to="/$clinic/resumo"
					params={{ clinic }}
					search={{ year: Number(month.slice(0, 4)) }}
				>
					Resumo de {month.slice(0, 4)}
				</BackLink>
				<PageHeader
					title={`Resumo de ${formatMonth(month)}`}
					description={`${counted(summary.entryCount, "lançamento", "lançamentos")} no mês.`}
				/>
				<MonthPicker
					month={shown.month}
					currentMonth={monthOf(options.today)}
					onChange={(next) => show({ month: next })}
				/>
			</div>
			<StatCards
				cards={[
					{ label: "Faturamento", valueCents: summary.revenueCents },
					{ label: "Recebido", valueCents: summary.receivedCents },
					{
						label: "Em aberto",
						valueCents: summary.openCents,
						note: overpaidNote(summary.overpaidCents),
					},
					{
						label: "Lucro líquido",
						valueCents: summary.netProfitCents,
						note: "após material e custos fixos",
					},
				]}
			/>
			<ResultLines summary={summary} />
			<KindLines
				clinic={clinic}
				month={month}
				byKind={statement.byKind}
				summary={summary}
			/>
			<ProcedureLines rows={statement.byProcedure} />
			<MethodLines rows={statement.byMethod} />
			<TransferLines clinic={clinic} month={month} rows={statement.transfers} />
			<FixedCostLines
				clinic={clinic}
				month={month}
				rows={statement.fixedCosts}
				totalCents={summary.fixedCostsCents}
			/>
		</section>
	);
}
