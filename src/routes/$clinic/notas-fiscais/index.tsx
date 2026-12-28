import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { EmptyState } from "../../../components/empty-state.tsx";
import { useInvoiceDialogs } from "../../../components/invoice-dialogs.tsx";
import { InvoiceList, PendingInvoiceList } from "../../../components/invoice-list.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { monthFromSearch } from "../../../components/month-search.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { useProgressiveRows } from "../../../components/progressive-rows.ts";
import { Section } from "../../../components/section.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { formatMonth, monthOf } from "../../../core/domain/dates.ts";
import { formatBRL } from "../../../core/domain/money.ts";
import { counted } from "../../../core/domain/text.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getInvoices, getPendingInvoices } from "../../../server/invoices.functions.ts";

interface InvoicesSearch {
	month?: string;
}

export const Route = createFileRoute("/$clinic/notas-fiscais/")({
	validateSearch: (search: Record<string, unknown>): InvoicesSearch => ({
		month: monthFromSearch(search),
	}),
	loaderDeps: ({ search }) => ({ month: search.month }),
	loader: async ({ params, deps }) => {
		const clinicSlug = params.clinic;
		const [issued, pending] = await Promise.all([
			getInvoices({ data: { clinicSlug, input: deps } }),
			getPendingInvoices({ data: { clinicSlug } }),
		]);
		return { issued, pending };
	},
	head: ({ match }) => clinicHead("Notas fiscais", match),
	component: Invoices,
});

/** What still has to be invoiced, of any month, and the invoices of one month. */
function Invoices() {
	const { issued, pending } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const { today } = useClinicOptions();
	const navigate = useNavigate();
	const dialogs = useInvoiceDialogs(clinic, {
		listed: {
			month: issued.month,
			open: (month) =>
				void navigate({
					to: "/$clinic/notas-fiscais",
					params: { clinic },
					search: { month },
				}),
		},
	});
	const { shown, show } = useSearchFilters<InvoicesSearch>(
		{ month: issued.month },
		(next, how) =>
			navigate({
				to: "/$clinic/notas-fiscais",
				params: { clinic },
				search: next,
				...how,
			}),
		{ steps: ["month"] },
	);
	const waiting = useProgressiveRows(pending.items, "pending", "pending");
	const rows = useProgressiveRows(issued.invoices, issued.month);
	const { totals } = issued;

	return (
		<section className="flex flex-col gap-4">
			<PageHeader title="Notas fiscais" />
			<Section
				title="Notas a emitir"
				note={
					pending.items.length > 0
						? `${counted(pending.items.length, "nota", "notas")}, ${formatBRL(pending.missingCents)}, de qualquer mês.`
						: undefined
				}
			>
				{pending.items.length === 0 ? (
					<EmptyState title="Nenhuma nota a emitir." />
				) : (
					<PendingInvoiceList
						clinic={clinic}
						items={waiting.visible}
						actions={dialogs}
					/>
				)}
				{waiting.hasMore ? (
					<LoadMore
						shownText={`Mostrando ${waiting.shown} de ${counted(waiting.total, "nota", "notas")}.`}
						onLoadMore={waiting.showMore}
					/>
				) : null}
			</Section>
			<MonthPicker
				month={shown.month ?? issued.month}
				currentMonth={monthOf(today)}
				onChange={(month) => show({ month })}
			/>
			<StatCards
				cards={[
					{ label: "Faturamento", valueCents: totals.invoicedCents },
					{
						label: "Imposto",
						valueCents: totals.taxCents,
						note: "vence no mês seguinte",
					},
				]}
			/>
			<Section title={`Emitidas em ${formatMonth(issued.month)}`}>
				{rows.total === 0 ? (
					<EmptyState title="Nenhuma nota emitida no mês." />
				) : (
					<InvoiceList
						clinic={clinic}
						invoices={rows.visible}
						actions={dialogs}
						showWho
					/>
				)}
				{rows.hasMore ? (
					<LoadMore
						shownText={`Mostrando ${rows.shown} de ${counted(rows.total, "nota", "notas")}.`}
						onLoadMore={rows.showMore}
					/>
				) : null}
			</Section>
			{dialogs.dialogs}
		</section>
	);
}
