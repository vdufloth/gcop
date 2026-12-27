import { createFileRoute, Link } from "@tanstack/react-router";
import { AppointmentList } from "../../../components/appointment-list.tsx";
import { BackLink } from "../../../components/back-link.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { counted } from "../../../core/domain/text.ts";
import { OPEN_APPOINTMENTS_MAX } from "../../../core/use-cases/appointments.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { findOpenAppointments } from "../../../server/appointments.functions.ts";
import { OPEN_PAGE, shownCount } from "./-open-page.ts";

export const Route = createFileRoute("/$clinic/atendimentos/em-aberto")({
	validateSearch: (search: Record<string, unknown>): { show?: number } => {
		const show = shownCount(search);
		return show === OPEN_PAGE ? {} : { show };
	},
	loaderDeps: ({ search }) => ({ limit: search.show ?? OPEN_PAGE }),
	loader: ({ params, deps }) =>
		findOpenAppointments({ data: { clinicSlug: params.clinic, input: deps } }),
	head: ({ match }) => clinicHead("Em aberto", match),
	component: OpenAppointments,
});

/** Every appointment with something to receive, of any month, oldest first. */
function OpenAppointments() {
	const open = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const { show = OPEN_PAGE } = Route.useSearch();
	const canShowMore = open.hasMore && show < OPEN_APPOINTMENTS_MAX;

	return (
		<section className="flex flex-col gap-4">
			<div>
				<BackLink to="/$clinic/atendimentos" params={{ clinic }}>
					Atendimentos
				</BackLink>
				<PageHeader
					title="Em aberto"
					description="Atendimentos de qualquer mês com saldo a receber (em aberto ou parciais), do mais antigo ao mais novo."
				/>
			</div>
			<StatCards cards={[{ label: "A receber", valueCents: open.total.openCents }]} />
			<p className="text-sm text-muted-foreground">
				{counted(open.total.count, "atendimento", "atendimentos")} com saldo
				{open.hasMore ? `; mostrando os ${open.appointments.length} mais antigos` : ""}.
			</p>
			{open.appointments.length === 0 ? (
				<EmptyState title="Nenhum atendimento em aberto." />
			) : (
				<AppointmentList clinic={clinic} appointments={open.appointments} />
			)}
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
