import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "../../../components/empty-state.tsx";
import { useFollowUpDialogs } from "../../../components/follow-up-dialogs.tsx";
import {
	type FollowUpActions,
	FollowUpList,
} from "../../../components/follow-up-list.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { NameFilter } from "../../../components/name-filter.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { ScrollTabsList, TabPanel } from "../../../components/scroll-tabs.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Tabs, TabsTrigger } from "../../../components/ui/tabs.tsx";
import { useEntryState } from "../../../components/use-entry-memory.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { counted } from "../../../core/domain/text.ts";
import { nameMatches } from "../../../core/domain/totals.ts";
import type {
	FollowUpBoard,
	FollowUpView,
} from "../../../core/use-cases/follow-ups.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { loadBoard, useDoneFollowUps } from "./-done-follow-ups.ts";
import { FOLLOW_UP_TABS, type FollowUpTab, tabFromSearch } from "./-tabs.ts";

export const Route = createFileRoute("/$clinic/retornos/")({
	validateSearch: (search: Record<string, unknown>): { tab?: FollowUpTab } => ({
		tab: tabFromSearch(search),
	}),
	loader: {
		handler: ({ params, location }) => loadBoard(params.clinic, location),
		// "Back" waits for the list as it was left, as in Pacientes.
		staleReloadMode: "blocking",
	},
	shouldReload: ({ cause }) => cause === "enter" || undefined,
	head: ({ match }) => clinicHead("Retornos", match),
	component: FollowUps,
});

/** What each tab says when it has nothing, and under its list. */
function tabNotes(
	alertDays: number,
): Record<FollowUpTab, { empty: string; note: string }> {
	return {
		atrasados: {
			empty: "Nenhum retorno atrasado.",
			note: "Em aberto, com a data prevista já passada. Do mais atrasado ao mais recente.",
		},
		proximos: {
			empty: `Nenhum retorno previsto para os próximos ${alertDays} dias.`,
			note: `Em aberto, previstos de hoje até daqui a ${alertDays} dias (a antecedência fica em Configurações).`,
		},
		"sem-data": {
			empty: "Nenhum retorno sem data.",
			note: "Em aberto, ainda sem data prevista.",
		},
		"mais-adiante": {
			empty: "Nenhum retorno mais adiante.",
			note: `Em aberto, previstos para depois dos próximos ${alertDays} dias.`,
		},
		concluidos: {
			empty: "Nenhum retorno concluído.",
			note: "Compareceu ou desistiu. Os últimos encerrados primeiro; os mais antigos, sem o dia em que foram encerrados, ficam no fim.",
		},
	};
}

/** The tabs narrowed by the name typed, with how many there are in each. */
function useBoardByName(clinic: string, board: FollowUpBoard, name: string) {
	const done = useDoneFollowUps(clinic, board, name);
	const ofName = (followUps: FollowUpView[]) =>
		followUps.filter((followUp) => nameMatches(followUp.patientName, name));
	const lists = {
		overdue: ofName(board.overdue),
		upcoming: ofName(board.upcoming),
		undated: ofName(board.undated),
		later: ofName(board.later),
		done: ofName(done.followUps),
	};
	const countOf = (group: keyof typeof lists): number | null => {
		if (group !== "done") return lists[group].length;
		return done.isAnswered ? done.total : null;
	};
	return { done, lists, countOf };
}

function FollowUps() {
	const board = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const followUps = useFollowUpDialogs(clinic);
	// Never in the address: only "back" finds it again.
	const [name, setName] = useEntryState("name", "");
	const { done, lists, countOf } = useBoardByName(clinic, board, name);
	const notes = tabNotes(board.alertDays);
	// The tab answers the tap at once; the address follows when the screen reloads.
	const { shown, show } = useSearchFilters<{ tab?: FollowUpTab }>(search, (next, how) =>
		navigate({
			to: "/$clinic/retornos",
			params: { clinic },
			search: next,
			// Another tab keeps the dialogs and what is typed in them: nothing to ask.
			ignoreBlocker: true,
			...how,
		}),
	);
	const tab = shown.tab ?? FOLLOW_UP_TABS[0].value;
	const showTab = (next: string) => show({ tab: tabFromSearch({ tab: next }) });
	const isFiltered = name.trim() !== "";

	return (
		<section>
			<PageHeader title="Retornos">
				<Button size="sm" onClick={() => followUps.add()}>
					<Plus aria-hidden="true" />
					Novo retorno
				</Button>
			</PageHeader>
			<div className="mb-3 sm:max-w-sm">
				<NameFilter label="Filtrar por paciente" value={name} onChange={setName} />
			</div>
			<Tabs value={tab} onValueChange={showTab}>
				{/* Five tabs do not fit a phone in one row: the row scrolls, with a hint. */}
				<ScrollTabsList aria-label="Retornos por situação">
					{FOLLOW_UP_TABS.map(({ value, label, group }) => (
						<TabsTrigger key={value} value={value}>
							{label}
							<span className="tabular-nums text-muted-foreground">
								{countOf(group) ?? "…"}
							</span>
						</TabsTrigger>
					))}
				</ScrollTabsList>
				{FOLLOW_UP_TABS.map(({ value, group }) => (
					<TabPanel key={value} value={value} className="mt-2 flex flex-col gap-2">
						{group === "done" ? <SearchFailure done={done} /> : null}
						<TabList
							clinic={clinic}
							followUps={lists[group]}
							actions={followUps}
							empty={
								group === "done" && !done.isAnswered ? null : (
									<EmptyState
										title={
											isFiltered
												? "Nenhum retorno com esse nome nesta aba."
												: notes[value].empty
										}
									/>
								)
							}
						/>
						{group === "done" && done.hasMore ? (
							<LoadMore
								shownText={`Mostrando ${lists.done.length} de ${counted(done.total, "retorno", "retornos")}.`}
								onLoadMore={() => void done.loadMore()}
								busy={done.loadingMore}
							/>
						) : null}
						<p className="text-sm text-muted-foreground">{notes[value].note}</p>
					</TabPanel>
				))}
			</Tabs>
			{followUps.dialogs}
		</section>
	);
}

function TabList({
	clinic,
	followUps,
	actions,
	empty,
}: {
	clinic: string;
	followUps: FollowUpView[];
	actions: FollowUpActions;
	empty: ReactNode;
}) {
	if (followUps.length === 0) return empty;
	return <FollowUpList clinic={clinic} followUps={followUps} actions={actions} />;
}

/** The search in the closed ones did not answer: what is listed may not be all. */
function SearchFailure({ done }: { done: ReturnType<typeof useDoneFollowUps> }) {
	if (!done.failure) return null;
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
			<p role="alert" className="text-sm text-destructive">
				{done.failure}
			</p>
			{done.isAnswered ? null : (
				<Button type="button" size="sm" variant="outline" onClick={done.retry}>
					Tentar de novo
				</Button>
			)}
		</div>
	);
}
