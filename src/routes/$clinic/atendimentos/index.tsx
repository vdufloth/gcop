import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { overpaidNote } from "../../../components/appointment-list.tsx";
import { AppointmentRows } from "../../../components/appointment-table.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { activeOption, ListFilters } from "../../../components/list-filters.tsx";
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
import { useEntryState } from "../../../components/use-entry-memory.ts";
import { useSearchFilters } from "../../../components/use-search-filters.ts";
import type { SettlementStatus } from "../../../core/domain/appointment.ts";
import { monthOf } from "../../../core/domain/dates.ts";
import { counted } from "../../../core/domain/text.ts";
import { appointmentTotals, nameMatches } from "../../../core/domain/totals.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getAppointments } from "../../../server/appointments.functions.ts";

interface AppointmentsSearch {
	month?: string;
	status?: SettlementStatus;
	partner?: string;
}

/** Keeps only the filter values this screen knows. */
function validateSearch(search: Record<string, unknown>): AppointmentsSearch {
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
		return getAppointments({
			data: { clinicSlug: params.clinic, input: { ...filter, partnerId } },
		});
	},
	head: ({ match }) => clinicHead("Atendimentos", match),
	component: Appointments,
});

function Appointments() {
	const list = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const options = useClinicOptions();
	const navigate = useNavigate();
	// Never in the address: only "back" finds it again.
	const [name, setName] = useEntryState("name", "");
	// What the server applied, not what the address asked: an unknown month or
	// partner falls back, and the controls show where it fell to.
	const applied: AppointmentsSearch = {
		month: list.month,
		status: search.status,
		partner: list.partnerId ?? undefined,
	};
	const { shown, show } = useSearchFilters(
		applied,
		(next, how) =>
			navigate({
				to: "/$clinic/atendimentos",
				params: { clinic },
				search: next,
				...how,
			}),
		{ steps: ["month"] },
	);
	const appointments = list.appointments.filter((appointment) =>
		nameMatches(appointment.patientName, name),
	);
	const totals = name.trim() === "" ? list.totals : appointmentTotals(appointments);
	const filtered = Boolean(shown.status || shown.partner || name.trim());
	// Another month or filter starts the list again from its first rows.
	const rows = useProgressiveRows(
		appointments,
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
			<AppointmentFilters
				shown={shown}
				partners={options.partners}
				search={
					<NameFilter label="Filtrar por paciente" value={name} onChange={setName} />
				}
				onChange={show}
			/>
			{search.partner && !list.partnerId ? (
				<p role="status" className="text-sm text-muted-foreground">
					O parceiro do endereço não existe nesta clínica; mostrando todos.
				</p>
			) : null}
			<StatCards
				cards={[
					{ label: "Valor", valueCents: totals.billedCents },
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
			{appointments.length === 0 ? (
				<EmptyState
					title={
						filtered
							? "Nenhum atendimento com esses filtros."
							: "Nenhum atendimento no mês."
					}
				/>
			) : (
				<AppointmentRows
					clinic={clinic}
					appointments={rows.visible}
					label="Atendimentos"
				/>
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

function AppointmentFilters({
	shown,
	partners,
	search,
	onChange,
}: {
	shown: AppointmentsSearch;
	partners: { id: string; name: string }[];
	/** The search by name, which is not in the address. */
	search: ReactNode;
	onChange: (changes: Partial<AppointmentsSearch>) => void;
}) {
	const partnerOptions = partners.map(({ id, name }) => ({ value: id, label: name }));
	return (
		<ListFilters
			columns={3}
			search={search}
			active={[
				...activeOption("Situação", shown.status, SETTLEMENT_OPTIONS, () =>
					onChange({ status: undefined }),
				),
				...activeOption("Parceiro", shown.partner, partnerOptions, () =>
					onChange({ partner: undefined }),
				),
			]}
		>
			<OptionSelect
				aria-label="Situação"
				value={shown.status ?? ""}
				emptyLabel="Todas as situações"
				options={SETTLEMENT_OPTIONS}
				onChange={(event) =>
					onChange({
						status: (event.currentTarget.value ||
							undefined) as AppointmentsSearch["status"],
					})
				}
			/>
			<OptionSelect
				aria-label="Parceiro"
				value={shown.partner ?? ""}
				emptyLabel="Todos os parceiros"
				options={partnerOptions}
				onChange={(event) =>
					onChange({ partner: event.currentTarget.value || undefined })
				}
			/>
		</ListFilters>
	);
}
