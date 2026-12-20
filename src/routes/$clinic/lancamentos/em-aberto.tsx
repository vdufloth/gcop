import { createFileRoute, Link } from "@tanstack/react-router";
import { BackLink } from "../../../components/back-link.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { EntryList } from "../../../components/entry-list.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { counted } from "../../../core/domain/text.ts";
import { OPEN_ENTRIES_MAX } from "../../../core/use-cases/entries.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { findOpenEntries } from "../../../server/entries.functions.ts";
import { OPEN_PAGE, shownCount } from "./-open-page.ts";

export const Route = createFileRoute("/$clinic/lancamentos/em-aberto")({
	validateSearch: (search: Record<string, unknown>): { show?: number } => {
		const show = shownCount(search);
		return show === OPEN_PAGE ? {} : { show };
	},
	loaderDeps: ({ search }) => ({ limit: search.show ?? OPEN_PAGE }),
	loader: ({ params, deps }) =>
		findOpenEntries({ data: { clinicSlug: params.clinic, input: deps } }),
	head: ({ match }) => clinicHead("Em aberto", match.context),
	component: OpenEntries,
});

/** Every entry with something to receive, of any month, oldest first. */
function OpenEntries() {
	const open = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const { show = OPEN_PAGE } = Route.useSearch();
	const canShowMore = open.hasMore && show < OPEN_ENTRIES_MAX;

	return (
		<section className="flex flex-col gap-4">
			<div>
				<BackLink to="/$clinic/lancamentos" params={{ clinic }}>
					Lançamentos
				</BackLink>
				<PageHeader
					title="Em aberto"
					description="Lançamentos de qualquer mês com saldo a receber (em aberto ou parciais), do mais antigo ao mais novo."
				/>
			</div>
			<StatCards cards={[{ label: "A receber", valueCents: open.total.openCents }]} />
			<p className="text-sm text-muted-foreground">
				{counted(open.total.count, "lançamento", "lançamentos")} com saldo
				{open.hasMore ? `; mostrando os ${open.entries.length} mais antigos` : ""}.
			</p>
			{open.entries.length === 0 ? (
				<EmptyState title="Nenhum lançamento em aberto." />
			) : (
				<EntryList clinic={clinic} entries={open.entries} />
			)}
			{canShowMore ? (
				<Button variant="outline" className="self-center" asChild>
					<Link
						to="/$clinic/lancamentos/em-aberto"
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
					A lista para em {OPEN_ENTRIES_MAX}. Os demais aparecem conforme estes forem
					recebidos.
				</p>
			) : null}
		</section>
	);
}
