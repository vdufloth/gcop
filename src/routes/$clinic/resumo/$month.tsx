import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BackLink } from "../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../components/clinic-not-found.tsx";
import { overpaidNote } from "../../../components/entry-list.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { formatMonth, monthOf, yearOf } from "../../../core/domain/dates.ts";
import { counted } from "../../../core/domain/text.ts";
import { clinicHead } from "../../../lib/page-title.ts";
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
	head: ({ match, loaderData }) =>
		clinicHead(
			loaderData ? `Resumo de ${formatMonth(loaderData.month)}` : "Resumo",
			match.context,
		),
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
					search={{ year: yearOf(month) }}
				>
					Resumo de {yearOf(month)}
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
			{statement.forecast ? (
				<p role="note" className="rounded-lg border border-dashed p-3 text-sm">
					<span className="font-medium">Previsão.</span> Este mês ainda não chegou: os
					custos fixos já contam, o resto aparece conforme os lançamentos. Ele fica fora
					do total do ano.
				</p>
			) : null}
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
						note: statement.forecast ? "previsão" : "após material e custos fixos",
					},
				]}
			/>
			<ResultLines summary={summary} />
			<TransferLines
				clinic={clinic}
				month={month}
				rows={statement.transfers}
				totalCents={summary.transferTotalCents}
			/>
			<KindLines
				clinic={clinic}
				month={month}
				byKind={statement.byKind}
				summary={summary}
			/>
			<ProcedureLines rows={statement.byProcedure} />
			<MethodLines rows={statement.byMethod} />
			<FixedCostLines
				clinic={clinic}
				month={month}
				rows={statement.fixedCosts}
				totalCents={summary.fixedCostsCents}
			/>
		</section>
	);
}
