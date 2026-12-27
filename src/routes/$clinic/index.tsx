import { createFileRoute, Link } from "@tanstack/react-router";
import { CirclePlus, Plus } from "lucide-react";
import { AppointmentList, overpaidNote } from "../../components/appointment-list.tsx";
import { MONEY_IN } from "../../components/clinic-nav.tsx";
import { EmptyState } from "../../components/empty-state.tsx";
import { ExpectedRevenueList } from "../../components/expected-revenue-list.tsx";
import { FollowUpList } from "../../components/follow-up-list.tsx";
import { useInvoiceDialogs } from "../../components/invoice-dialogs.tsx";
import { PendingInvoiceList } from "../../components/invoice-list.tsx";
import { useOtherRevenueDialogs } from "../../components/other-revenue-dialogs.tsx";
import { StatCards } from "../../components/stat-cards.tsx";
import { Button } from "../../components/ui/button.tsx";
import { formatMonth } from "../../core/domain/dates.ts";
import { formatBRL } from "../../core/domain/money.ts";
import { counted } from "../../core/domain/text.ts";
import { clinicHead } from "../../lib/page-title.ts";
import { findOpenAppointments } from "../../server/appointments.functions.ts";
import { getCurrentMonthSummary } from "../../server/clinic.functions.ts";
import { getFollowUpAlerts } from "../../server/follow-ups.functions.ts";
import { getPendingInvoices } from "../../server/invoices.functions.ts";
import { getExpectedRevenue } from "../../server/other-revenues.functions.ts";

/** How many open appointments the home screen lists. */
const OPEN_APPOINTMENTS_SHOWN = 10;
/** How many invoices to issue it lists. */
const PENDING_INVOICES_SHOWN = 5;

export const Route = createFileRoute("/$clinic/")({
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const [summary, open, expected, invoices, followUps] = await Promise.all([
			getCurrentMonthSummary({ data: { clinicSlug } }),
			findOpenAppointments({
				data: { clinicSlug, input: { limit: OPEN_APPOINTMENTS_SHOWN } },
			}),
			getExpectedRevenue({ data: { clinicSlug } }),
			getPendingInvoices({
				data: { clinicSlug, input: { limit: PENDING_INVOICES_SHOWN } },
			}),
			getFollowUpAlerts({ data: { clinicSlug } }),
		]);
		return { summary, open, expected, invoices, followUps };
	},
	head: ({ match }) => clinicHead("Início", match),
	component: Dashboard,
});

function Dashboard() {
	const { summary, open, expected, invoices, followUps } = Route.useLoaderData();
	const { clinic } = Route.useParams();

	return (
		<section className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold">Resumo de {formatMonth(summary.month)}</h1>
			{/* A tap on the cards opens the month. For the keyboard and screen readers
			    the cards are plain figures and "Ver o resumo do mês" below is the link:
			    a link named by all the figures would be read as one long name. */}
			<div className="relative rounded-lg hover:bg-accent/50">
				<Link
					to="/$clinic/resumo/$month"
					params={{ clinic, month: summary.month }}
					tabIndex={-1}
					aria-hidden="true"
					className="absolute inset-0 z-10 rounded-lg"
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
							note: "após material e despesas",
						},
					]}
				/>
			</div>
			<p className="text-sm text-muted-foreground">
				{counted(summary.appointmentCount, "atendimento", "atendimentos")} no mês.
				Faturamento são as notas fiscais emitidas; Recebido segue a data do pagamento e
				Em aberto, a data do atendimento.{" "}
				<Link
					to="/$clinic/resumo/$month"
					params={{ clinic, month: summary.month }}
					className="underline"
				>
					Ver o resumo do mês
				</Link>
			</p>
			<div className="flex flex-wrap gap-2">
				<Button asChild>
					<Link to="/$clinic/atendimentos/novo" params={{ clinic }}>
						<Plus aria-hidden="true" />
						Novo atendimento
					</Link>
				</Button>
				<Button variant="outline" asChild>
					<Link to="/$clinic/recebimentos" params={{ clinic }} search={{ new: true }}>
						<CirclePlus aria-hidden="true" className={MONEY_IN} />
						Registrar recebimento
					</Link>
				</Button>
			</div>

			<h2 className="mt-2 font-medium">Atendimentos em aberto</h2>
			{open.appointments.length === 0 ? (
				<EmptyState title="Nenhum atendimento em aberto." />
			) : (
				<AppointmentList clinic={clinic} appointments={open.appointments} />
			)}
			{open.total.count > 0 ? (
				<p className="text-sm text-muted-foreground">
					{open.hasMore
						? `Mostrando os ${open.appointments.length} mais antigos. `
						: null}
					<Link
						to="/$clinic/atendimentos/em-aberto"
						params={{ clinic }}
						className="underline"
					>
						{seeAll(open.total.count, ["atendimento", "atendimentos"])} em aberto de
						todos os meses
					</Link>{" "}
					({formatBRL(open.total.openCents)} a receber).
				</p>
			) : null}

			<ExpectedRevenue clinic={clinic} expected={expected} />
			<InvoicesToIssue clinic={clinic} pending={invoices} />
			<FollowUpAlerts clinic={clinic} alerts={followUps} />
		</section>
	);
}

/** What payers still have to pay; nothing at all when they owe nothing. */
function ExpectedRevenue({
	clinic,
	expected,
}: {
	clinic: string;
	expected: Awaited<ReturnType<typeof getExpectedRevenue>>;
}) {
	const revenues = useOtherRevenueDialogs(clinic);
	return (
		<>
			{expected.items.length > 0 ? (
				<>
					<h2 className="mt-2 font-medium">Outras receitas a receber</h2>
					<ExpectedRevenueList items={expected.items} actions={revenues} />
				</>
			) : null}
			{revenues.dialogs}
		</>
	);
}

/** The oldest invoices still to issue; nothing at all when there is none. */
function InvoicesToIssue({
	clinic,
	pending,
}: {
	clinic: string;
	pending: Awaited<ReturnType<typeof getPendingInvoices>>;
}) {
	const dialogs = useInvoiceDialogs(clinic);
	const { items, count, missingCents } = pending;
	return (
		<>
			{items.length > 0 ? (
				<>
					<h2 className="mt-2 font-medium">Notas a emitir</h2>
					<PendingInvoiceList clinic={clinic} items={items} actions={dialogs} />
					<p className="text-sm text-muted-foreground">
						{count > items.length
							? `Mostrando as ${items.length} mais antigas. `
							: null}
						<Link to="/$clinic/notas-fiscais" params={{ clinic }} className="underline">
							{count === 1 ? "Ver a nota a emitir" : `Ver as ${count} notas a emitir`}
						</Link>{" "}
						({formatBRL(missingCents)}).
					</p>
				</>
			) : null}
			{dialogs.dialogs}
		</>
	);
}

type Alerts = Awaited<ReturnType<typeof getFollowUpAlerts>>;

/**
 * Overdue and upcoming follow-ups, the first few of each in two lines apiece,
 * with links to the follow-up screen for the rest and for the actions.
 */
function FollowUpAlerts({ clinic, alerts }: { clinic: string; alerts: Alerts }) {
	const { overdue, upcoming, overdueCount, upcomingCount } = alerts;
	return (
		<>
			<h2 className="mt-2 font-medium">Retornos atrasados</h2>
			{overdue.length === 0 ? (
				<EmptyState title="Nenhum retorno atrasado." />
			) : (
				<FollowUpList clinic={clinic} followUps={overdue} compact />
			)}
			<AlertsFooter
				clinic={clinic}
				shown={overdue.length}
				total={overdueCount}
				cut="mais atrasados"
				all={["atrasado", "atrasados"]}
			/>
			<h2 className="mt-2 font-medium">Próximos retornos</h2>
			{upcoming.length === 0 ? (
				<EmptyState title="Nenhum retorno previsto para os próximos dias." />
			) : (
				<FollowUpList clinic={clinic} followUps={upcoming} compact />
			)}
			<AlertsFooter
				clinic={clinic}
				shown={upcoming.length}
				total={upcomingCount}
				cut="mais próximos"
				all={["próximo", "próximos"]}
				tab="proximos"
			/>
		</>
	);
}

/** "Mostrando os 5 mais atrasados. Ver os 7 atrasados", or the way to every follow-up. */
function AlertsFooter({
	clinic,
	shown,
	total,
	cut,
	all,
	tab,
}: {
	clinic: string;
	shown: number;
	total: number;
	cut: string;
	/** The noun of the count, singular and plural. */
	all: [singular: string, plural: string];
	tab?: "proximos";
}) {
	return (
		<p className="text-sm text-muted-foreground">
			{total > shown ? `Mostrando os ${shown} ${cut}. ` : null}
			<Link
				to="/$clinic/retornos"
				params={{ clinic }}
				search={{ tab }}
				className="underline"
			>
				{total > 0 ? seeAll(total, all) : "Ver todos os retornos"}
			</Link>
		</p>
	);
}

/**
 * The link to every follow-up of a kind, agreeing in number.
 *
 * Example: `seeAll(1, ["atrasado", "atrasados"])` → `"Ver o 1 atrasado"`.
 */
function seeAll(total: number, [singular, plural]: [string, string]): string {
	return `Ver ${total === 1 ? "o" : "os"} ${counted(total, singular, plural)}`;
}
