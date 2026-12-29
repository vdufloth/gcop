import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { overpaidNote } from "../../../components/appointment-list.tsx";
import { BackLink } from "../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../components/clinic-not-found.tsx";
import { ExtendSeries } from "../../../components/extend-series.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { PrintButton } from "../../../components/paper.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { formatMonth, monthOf, yearOf } from "../../../core/domain/dates.ts";
import { counted } from "../../../core/domain/text.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getMonthDetail } from "../../../server/summaries.functions.ts";
import { MonthPaper } from "./-month-paper.tsx";
import {
	ExpenseLines,
	InvoiceLines,
	MethodLines,
	ProcedureLines,
	ResultLines,
	SourceLines,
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
			match,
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
	const { shown, show } = useSearchFilters(
		{ month },
		(next, how) =>
			navigate({
				to: "/$clinic/resumo/$month",
				params: { clinic, month: next.month },
				...how,
			}),
		{ steps: ["month"] },
	);

	return (
		<>
			<section className="flex flex-col gap-4 print:hidden">
				<div>
					<BackLink
						to="/$clinic/resumo"
						params={{ clinic }}
						search={{ year: yearOf(month) }}
						accepts={(before) =>
							Number(before.get("year") ?? yearOf(options.today)) === yearOf(month)
						}
					>
						Resumo mensal de {yearOf(month)}
					</BackLink>
					<PageHeader
						title={`Resumo de ${formatMonth(month)}`}
						description={`${counted(summary.appointmentCount, "atendimento", "atendimentos")} no mês.`}
					>
						<PrintButton />
					</PageHeader>
					<MonthPicker
						month={shown.month}
						currentMonth={monthOf(options.today)}
						onChange={(next) => show({ month: next })}
					/>
				</div>
				{statement.forecast ? (
					<p role="note" className="rounded-lg border border-dashed p-3 text-sm">
						<span className="font-medium">Previsão.</span> Este mês ainda não chegou: as
						despesas já registradas contam, o resto aparece conforme os atendimentos.
						Ele fica fora do total do ano.
					</p>
				) : null}
				<ExtendSeries
					clinic={clinic}
					missing={statement.missingRecurring}
					period="deste mês"
				/>
				<StatCards
					cards={[
						{ label: "Faturamento", valueCents: summary.invoicedCents },
						{ label: "Recebido", valueCents: summary.receivedCents },
						{
							label: "Em aberto",
							valueCents: summary.openCents,
							note: overpaidNote(summary.overpaidCents),
						},
						{
							label: "Lucro líquido",
							valueCents: summary.netProfitCents,
							redBelowZero: true,
							note: statement.forecast
								? "previsão"
								: "após imposto, comissões, material e despesas",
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
				<InvoiceLines
					clinic={clinic}
					month={month}
					count={statement.invoiceCount}
					summary={summary}
				/>
				<SourceLines
					clinic={clinic}
					month={month}
					rows={statement.bySource}
					totalCents={summary.receivedCents}
				/>
				<ProcedureLines rows={statement.byProcedure} totalCents={summary.billedCents} />
				<MethodLines rows={statement.byMethod} />
				<ExpenseLines
					clinic={clinic}
					month={month}
					rows={statement.expenses}
					totalCents={summary.expensesCents}
				/>
			</section>
			<MonthPaper statement={statement} today={options.today} />
		</>
	);
}
