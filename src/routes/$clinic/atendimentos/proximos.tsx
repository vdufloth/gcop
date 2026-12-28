import { createFileRoute, Link } from "@tanstack/react-router";
import { BackLink } from "../../../components/back-link.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { useFollowUpDialogs } from "../../../components/follow-up-dialogs.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { useProgressiveRows } from "../../../components/progressive-rows.ts";
import { UpcomingList } from "../../../components/upcoming-list.tsx";
import { nothingUpcoming, upcomingTip } from "../../../core/domain/home.ts";
import { counted } from "../../../core/domain/text.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getUpcomingVisits } from "../../../server/home.functions.ts";

export const Route = createFileRoute("/$clinic/atendimentos/proximos")({
	loader: ({ params }) => getUpcomingVisits({ data: { clinicSlug: params.clinic } }),
	head: ({ match }) => clinicHead("Próximos atendimentos", match),
	component: Upcoming,
});

/**
 * Every patient expected within the clinic's alert window, the soonest first.
 * Who was due today can be marked "Compareceu" right here.
 */
function Upcoming() {
	const { visits, today, alertDays, dueToday } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const followUps = useFollowUpDialogs(clinic);
	const rows = useProgressiveRows(visits, "upcoming");
	return (
		<section className="flex flex-col gap-4">
			<div>
				<BackLink to="/$clinic/atendimentos" params={{ clinic }}>
					Atendimentos
				</BackLink>
				<PageHeader
					title="Próximos atendimentos"
					description={upcomingTip(alertDays)}
				/>
			</div>
			{visits.length === 0 ? (
				<EmptyState title={nothingUpcoming(alertDays)} />
			) : (
				<UpcomingList
					clinic={clinic}
					visits={rows.visible}
					today={today}
					detailed
					attendance={{ followUps: dueToday, actions: followUps }}
				/>
			)}
			{rows.hasMore ? (
				<LoadMore
					shownText={`Mostrando ${rows.shown} de ${counted(rows.total, "atendimento", "atendimentos")}.`}
					onLoadMore={rows.showMore}
				/>
			) : null}
			<p className="text-sm text-muted-foreground">
				Atrasados e sem data ficam em{" "}
				<Link to="/$clinic/retornos" params={{ clinic }} className="underline">
					Retornos
				</Link>
				.
			</p>
			{followUps.dialogs}
		</section>
	);
}
