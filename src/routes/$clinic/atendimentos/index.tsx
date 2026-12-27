import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "../../../components/empty-state.tsx";
import { overpaidNote } from "../../../components/entry-list.tsx";
import { EntryRows } from "../../../components/entry-table.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { monthFromSearch } from "../../../components/month-search.ts";
import { NameFilter } from "../../../components/name-filter.tsx";
import { OptionSelect } from "../../../components/option-select.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { useProgressiveRows } from "../../../components/progressive-rows.ts";
import { StatCards } from "../../../components/stat-cards.tsx";
import { SETTLEMENT_OPTIONS } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import { monthOf } from "../../../core/domain/dates.ts";
import type { SettlementStatus } from "../../../core/domain/entry.ts";
import { counted } from "../../../core/domain/text.ts";
import { entryTotals, nameMatches } from "../../../core/domain/totals.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getEntries } from "../../../server/entries.functions.ts";

interface EntriesSearch {
	month?: string;
	status?: SettlementStatus;
	partner?: string;
}

/** Keeps only the filter values this screen knows. */
function validateSearch(search: Record<string, unknown>): EntriesSearch {
	const status = SETTLEMENT_OPTIONS.find((option) => option.value === search.status);
	const partner = typeof search.partner === "string" ? search.partner.slice(0, 64) : "";
	return {
		month: monthFromSearch(search),
		status: status?.value,
		partner: partner || undefined,
	};
}

export const Route = createFileRoute("/$clinic/atendimentos/")({
	validateSearch,
	loaderDeps: ({ search }) => search,
	loader: ({ params, deps }) => {
		const { partner: partnerId, ...filter } = deps;
		return getEntries({
			data: { clinicSlug: params.clinic, input: { ...filter, partnerId } },
		});
	},
	head: ({ match }) => clinicHead("Atendimentos", match),
	component: Entries,
});

function Entries() {
	const list = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const options = useClinicOptions();
	const navigate = useNavigate();
	const [name, setName] = useState("");
	// What the server applied, not what the address asked: an unknown month or
	// partner falls back, and the controls show where it fell to.
	const applied: EntriesSearch = {
		month: list.month,
		status: search.status,
		partner: list.partnerId ?? undefined,
	};
	const { shown, show } = useSearchFilters(applied, (next) =>
		navigate({
			to: "/$clinic/atendimentos",
			params: { clinic },
			search: next,
			replace: true,
		}),
	);
	const entries = list.entries.filter((entry) => nameMatches(entry.patientName, name));
	const totals = name.trim() === "" ? list.totals : entryTotals(entries);
	const filtered = Boolean(shown.status || shown.partner || name.trim());
	// Another month or filter starts the list again from its first rows.
	const rows = useProgressiveRows(
		entries,
		[list.month, search.status, list.partnerId, name.trim()].join("|"),
	);

	return (
		<section className="flex flex-col gap-4">
			<PageHeader title="Atendimentos">
				<Button size="sm" asChild>
					<Link to="/$clinic/atendimentos/novo" params={{ clinic }}>
						<Plus aria-hidden="true" />
						Novo atendimento
					</Link>
				</Button>
			</PageHeader>
			<MonthPicker
				month={shown.month ?? list.month}
				currentMonth={monthOf(options.today)}
				onChange={(month) => show({ month })}
			/>
			<EntryFilters shown={shown} partners={options.partners} onChange={show} />
			{search.partner && !list.partnerId ? (
				<p role="status" className="text-sm text-muted-foreground">
					O parceiro do endereço não existe nesta clínica; mostrando todos.
				</p>
			) : null}
			<NameFilter label="Filtrar por paciente" value={name} onChange={setName} />
			<StatCards
				cards={[
					{ label: "Faturado", valueCents: totals.billedCents },
					{ label: "Recebido destes atendimentos", valueCents: totals.receivedCents },
					{
						label: "Em aberto",
						valueCents: totals.openCents,
						note: overpaidNote(totals.overpaidCents),
					},
				]}
			/>
			<p className="text-sm text-muted-foreground">
				{counted(totals.count, "atendimento", "atendimentos")}
				{filtered ? " no filtro" : " no mês"}. “Recebido destes atendimentos” soma o que
				já entrou deles, em qualquer mês.{" "}
				<Link
					to="/$clinic/atendimentos/em-aberto"
					params={{ clinic }}
					className="underline"
				>
					Ver os em aberto de todos os meses
				</Link>
				.
			</p>
			{entries.length === 0 ? (
				<EmptyState
					title={
						filtered
							? "Nenhum atendimento com esses filtros."
							: "Nenhum atendimento no mês."
					}
				/>
			) : (
				<EntryRows clinic={clinic} entries={rows.visible} label="Atendimentos" />
			)}
			{rows.hasMore ? (
				<LoadMore
					shownText={`Mostrando ${rows.shown} de ${counted(rows.total, "atendimento", "atendimentos")}.`}
					onLoadMore={rows.showMore}
				/>
			) : null}
		</section>
	);
}

function EntryFilters({
	shown,
	partners,
	onChange,
}: {
	shown: EntriesSearch;
	partners: { id: string; name: string }[];
	onChange: (changes: Partial<EntriesSearch>) => void;
}) {
	return (
		<div className="grid gap-2 sm:grid-cols-2">
			<OptionSelect
				aria-label="Situação"
				value={shown.status ?? ""}
				emptyLabel="Todas as situações"
				options={SETTLEMENT_OPTIONS}
				onChange={(event) =>
					onChange({
						status: (event.currentTarget.value || undefined) as EntriesSearch["status"],
					})
				}
			/>
			<OptionSelect
				aria-label="Parceiro"
				value={shown.partner ?? ""}
				emptyLabel="Todos os parceiros"
				options={partners.map(({ id, name }) => ({ value: id, label: name }))}
				onChange={(event) =>
					onChange({ partner: event.currentTarget.value || undefined })
				}
			/>
		</div>
	);
}
