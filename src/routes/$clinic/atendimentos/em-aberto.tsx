import { createFileRoute, Link } from "@tanstack/react-router";
import { AppointmentList } from "../../../components/appointment-list.tsx";
import { BackLink } from "../../../components/back-link.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { ExpectedRevenueList } from "../../../components/expected-revenue-list.tsx";
import { useOtherRevenueDialogs } from "../../../components/other-revenue-dialogs.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Section } from "../../../components/section.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { chargeTotals } from "../../../core/domain/home.ts";
import { counted } from "../../../core/domain/text.ts";
import { OPEN_APPOINTMENTS_MAX } from "../../../core/use-cases/appointments.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { findOpenAppointments } from "../../../server/appointments.functions.ts";
import { getExpectedRevenue } from "../../../server/other-revenues.functions.ts";
import { OPEN_PAGE, shownCount } from "./-open-page.ts";

export const Route = createFileRoute("/$clinic/atendimentos/em-aberto")({
	validateSearch: (search: Record<string, unknown>): { show?: number } => {
		const show = shownCount(search);
		return show === OPEN_PAGE ? {} : { show };
	},
	loaderDeps: ({ search }) => ({ limit: search.show ?? OPEN_PAGE }),
	loader: async ({ params, deps }) => {
		const clinicSlug = params.clinic;
		const [open, expected] = await Promise.all([
			findOpenAppointments({ data: { clinicSlug, input: deps } }),
			getExpectedRevenue({ data: { clinicSlug } }),
		]);
		return { open, expected };
	},
	head: ({ match }) => clinicHead("Em aberto", match),
	component: OpenAppointments,
});

/**
 * Everything still to be received, of any month: other revenue, then the
 * appointments with a balance, oldest first. The same total as on the home.
 */
function OpenAppointments() {
	const { open, expected } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const { show = OPEN_PAGE } = Route.useSearch();
	const revenues = useOtherRevenueDialogs(clinic);
	const canShowMore = open.hasMore && show < OPEN_APPOINTMENTS_MAX;
	const total = chargeTotals(open.total, expected.items);
	const parts = [
		counted(open.total.count, "atendimento", "atendimentos"),
		counted(expected.items.length, "outra receita", "outras receitas"),
	];

	return (
		<section className="flex flex-col gap-4">
			<div>
				<BackLink to="/$clinic/atendimentos" params={{ clinic }}>
					Atendimentos
				</BackLink>
				<PageHeader
					title="Em aberto"
					description="Tudo o que falta receber, de qualquer mês."
				/>
			</div>
			<StatCards cards={[{ label: "A receber", valueCents: total.totalCents }]} />
			<p className="text-sm text-muted-foreground">{parts.join(" e ")}.</p>
			{expected.items.length > 0 ? (
				<Section title="Outras receitas a receber">
					<ExpectedRevenueList items={expected.items} actions={revenues} />
				</Section>
			) : null}
			{revenues.dialogs}
			<Section
				title="Atendimentos com saldo"
				note={
					open.hasMore
						? `Mostrando os ${open.appointments.length} mais antigos.`
						: undefined
				}
			>
				{open.appointments.length === 0 ? (
					<EmptyState title="Nenhum atendimento em aberto." />
				) : (
					<AppointmentList clinic={clinic} appointments={open.appointments} />
				)}
			</Section>
			{canShowMore ? (
				<Button variant="outline" className="self-center" asChild>
					<Link
						to="/$clinic/atendimentos/em-aberto"
						params={{ clinic }}
						search={{ show: show + OPEN_PAGE }}
						replace
						resetScroll={false}
					>
						Ver mais
					</Link>
				</Button>
			) : null}
			{open.hasMore && !canShowMore ? (
				<p className="text-sm text-muted-foreground">
					A lista para em {OPEN_APPOINTMENTS_MAX}. Os demais aparecem conforme estes
					forem recebidos.
				</p>
			) : null}
		</section>
	);
}
