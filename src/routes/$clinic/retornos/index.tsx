import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { EmptyState } from "../../../components/empty-state.tsx";
import { useFollowUpDialogs } from "../../../components/follow-up-dialogs.tsx";
import { FollowUpList } from "../../../components/follow-up-list.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { ScrollTabsList } from "../../../components/scroll-tabs.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Tabs, TabsContent, TabsTrigger } from "../../../components/ui/tabs.tsx";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import {
	DONE_FOLLOW_UPS_SHOWN,
	type FollowUpBoard,
} from "../../../core/use-cases/follow-ups.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getFollowUps } from "../../../server/follow-ups.functions.ts";
import { FOLLOW_UP_TABS, type FollowUpTab, tabFromSearch } from "./-tabs.ts";

export const Route = createFileRoute("/$clinic/retornos/")({
	validateSearch: (search: Record<string, unknown>): { tab?: FollowUpTab } => ({
		tab: tabFromSearch(search),
	}),
	loader: ({ params }) => getFollowUps({ data: { clinicSlug: params.clinic } }),
	head: ({ match }) => clinicHead("Retornos", match),
	component: FollowUps,
});

/** What each tab says when it has nothing, and under its list. */
function tabNotes(
	board: FollowUpBoard,
): Record<FollowUpTab, { empty: string; note: string }> {
	const days = board.alertDays;
	return {
		atrasados: {
			empty: "Nenhum retorno atrasado.",
			note: "Em aberto, com a data prevista já passada. Do mais atrasado ao mais recente.",
		},
		proximos: {
			empty: `Nenhum retorno previsto para os próximos ${days} dias.`,
			note: `Em aberto, previstos de hoje até daqui a ${days} dias (a antecedência fica em Configurações).`,
		},
		"sem-data": {
			empty: "Nenhum retorno sem data.",
			note: "Em aberto, ainda sem data prevista.",
		},
		"mais-adiante": {
			empty: "Nenhum retorno mais adiante.",
			note: `Em aberto, previstos para depois dos próximos ${days} dias.`,
		},
		concluidos: {
			empty: "Nenhum retorno concluído.",
			note:
				board.counts.done > board.done.length
					? `Mostrando os ${DONE_FOLLOW_UPS_SHOWN} alterados por último, de ${board.counts.done}. Os demais estão na ficha de cada paciente.`
					: "Compareceu ou desistiu. Os alterados por último primeiro.",
		},
	};
}

function FollowUps() {
	const board = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const followUps = useFollowUpDialogs(clinic);
	const notes = tabNotes(board);
	// The tab answers the tap at once; the address follows when the screen reloads.
	const { shown, show } = useSearchFilters<{ tab?: FollowUpTab }>(search, (next) =>
		navigate({
			to: "/$clinic/retornos",
			params: { clinic },
			search: next,
			replace: true,
		}),
	);
	const tab = shown.tab ?? FOLLOW_UP_TABS[0].value;
	const showTab = (next: string) => show({ tab: tabFromSearch({ tab: next }) });

	return (
		<section>
			<PageHeader title="Retornos">
				<Button size="sm" onClick={() => followUps.add()}>
					<Plus aria-hidden="true" />
					Novo retorno
				</Button>
			</PageHeader>
			<Tabs value={tab} onValueChange={showTab}>
				{/* Five tabs do not fit a phone in one row: the row scrolls, with a hint. */}
				<ScrollTabsList aria-label="Retornos por situação">
					{FOLLOW_UP_TABS.map(({ value, label, group }) => (
						<TabsTrigger key={value} value={value}>
							{label}
							<span className="tabular-nums text-muted-foreground">
								{board.counts[group]}
							</span>
						</TabsTrigger>
					))}
				</ScrollTabsList>
				{FOLLOW_UP_TABS.map(({ value, group }) => (
					<TabsContent key={value} value={value} className="mt-2 flex flex-col gap-2">
						{board[group].length === 0 ? (
							<EmptyState title={notes[value].empty} />
						) : (
							<FollowUpList
								clinic={clinic}
								followUps={board[group]}
								actions={followUps}
							/>
						)}
						<p className="text-sm text-muted-foreground">{notes[value].note}</p>
					</TabsContent>
				))}
			</Tabs>
			{followUps.dialogs}
		</section>
	);
}
