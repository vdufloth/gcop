import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { EmptyState } from "../../../components/empty-state.tsx";
import { EntryList } from "../../../components/entry-list.tsx";
import { MonthPicker } from "../../../components/month-picker.tsx";
import { monthFromSearch } from "../../../components/month-search.ts";
import { OptionSelect } from "../../../components/option-select.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { StatCards } from "../../../components/stat-cards.tsx";
import { SETTLEMENT_OPTIONS } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { monthOf } from "../../../core/domain/dates.ts";
import type { EntryKind, SettlementStatus } from "../../../core/domain/entry.ts";
import { getEntries, getEntryOptions } from "../../../server/entries.functions.ts";
import { ENTRY_KIND_OPTIONS } from "./-entry-kinds.ts";

interface EntriesSearch {
	month?: string;
	status?: SettlementStatus;
	kind?: EntryKind;
	partner?: string;
}

/** Keeps only the filter values this screen knows. */
function validateSearch(search: Record<string, unknown>): EntriesSearch {
	const status = SETTLEMENT_OPTIONS.find((option) => option.value === search.status);
	const kind = ENTRY_KIND_OPTIONS.find((option) => option.value === search.kind);
	const partner = typeof search.partner === "string" ? search.partner.slice(0, 64) : "";
	return {
		month: monthFromSearch(search),
		status: status?.value,
		kind: kind?.value,
		partner: partner || undefined,
	};
}

export const Route = createFileRoute("/$clinic/lancamentos/")({
	validateSearch,
	loaderDeps: ({ search }) => search,
	loader: async ({ params, deps }) => {
		const { partner: partnerId, ...filter } = deps;
		const [list, options] = await Promise.all([
			getEntries({
				data: { clinicSlug: params.clinic, input: { ...filter, partnerId } },
			}),
			getEntryOptions({ data: { clinicSlug: params.clinic } }),
		]);
		return { list, options };
	},
	component: Entries,
});

function Entries() {
	const { list, options } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const filtered = Boolean(search.status || search.kind || search.partner);

	function show(changes: Partial<EntriesSearch>) {
		return navigate({
			to: "/$clinic/lancamentos",
			params: { clinic },
			// From the latest URL, not from this render: two quick changes must add up.
			search: (latest) => ({
				...latest,
				month: latest.month ?? list.month,
				...changes,
			}),
			replace: true,
		});
	}

	return (
		<section className="flex flex-col gap-4">
			<PageHeader title="Lançamentos">
				<Button size="sm" asChild>
					<Link to="/$clinic/lancamentos/novo" params={{ clinic }}>
						<Plus aria-hidden="true" />
						Novo lançamento
					</Link>
				</Button>
			</PageHeader>
			<MonthPicker
				month={list.month}
				currentMonth={monthOf(options.today)}
				onChange={(month) => show({ month })}
			/>
			<EntryFilters search={search} partners={options.partners} onChange={show} />
			<StatCards
				cards={[
					{ label: "Faturado", valueCents: list.totals.billedCents },
					{ label: "Recebido", valueCents: list.totals.receivedCents },
					{ label: "Em aberto", valueCents: list.totals.openCents },
				]}
			/>
			<p className="text-sm text-muted-foreground">
				{list.totals.count} lançamento(s){filtered ? " no filtro" : " no mês"}.
				“Recebido” soma o que já entrou desses lançamentos, em qualquer mês.
			</p>
			{list.entries.length === 0 ? (
				<EmptyState
					title={
						filtered
							? "Nenhum lançamento com esses filtros."
							: "Nenhum lançamento no mês."
					}
				/>
			) : (
				<EntryList clinic={clinic} entries={list.entries} />
			)}
		</section>
	);
}

function EntryFilters({
	search,
	partners,
	onChange,
}: {
	search: EntriesSearch;
	partners: { id: string; name: string }[];
	onChange: (changes: Partial<EntriesSearch>) => void;
}) {
	return (
		<div className="grid gap-2 sm:grid-cols-3">
			<OptionSelect
				aria-label="Situação"
				value={search.status ?? ""}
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
				value={search.partner ?? ""}
				emptyLabel="Todos os parceiros"
				options={partners.map(({ id, name }) => ({ value: id, label: name }))}
				onChange={(event) =>
					onChange({ partner: event.currentTarget.value || undefined })
				}
			/>
			<OptionSelect
				aria-label="Tipo"
				value={search.kind ?? ""}
				emptyLabel="Todos os tipos"
				options={ENTRY_KIND_OPTIONS}
				onChange={(event) =>
					onChange({
						kind: (event.currentTarget.value || undefined) as EntriesSearch["kind"],
					})
				}
			/>
		</div>
	);
}
