import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { EntryList } from "../../../../components/entry-list.tsx";
import { useFollowUpDialogs } from "../../../../components/follow-up-dialogs.tsx";
import { FollowUpList } from "../../../../components/follow-up-list.tsx";
import { HealthAlerts } from "../../../../components/health-alerts.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { ScrollTabsList, TabPanel } from "../../../../components/scroll-tabs.tsx";
import { InactiveBadge } from "../../../../components/status-badge.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { Tabs, TabsTrigger } from "../../../../components/ui/tabs.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { useSearchFilters } from "../../../../components/use-search-filters.ts";
import { clinicHead } from "../../../../lib/page-title.ts";
import { getNotesOf } from "../../../../server/clinical-notes.functions.ts";
import { getEntriesOf } from "../../../../server/entries.functions.ts";
import { getPatientFollowUps } from "../../../../server/follow-ups.functions.ts";
import { getHealthOf } from "../../../../server/health-forms.functions.ts";
import { getPatientRecord } from "../../../../server/patients.functions.ts";
import { getTeethOf } from "../../../../server/tooth-records.functions.ts";
import { HealthFormCard, HealthFormsPanel } from "./-health-forms.tsx";
import { PatientHistory } from "./-history.tsx";
import { PatientLifecycle } from "./-lifecycle.tsx";
import { Odontogram } from "./-odontogram.tsx";
import { PatientRegistrationView } from "./-registration-view.tsx";
import {
	nextOpen,
	PATIENT_TABS,
	type PatientSearch,
	patientSearchFrom,
	patientTabFromSearch,
} from "./-tabs.ts";

/** How many of the latest entries the summary shows. */
const LATEST_ENTRIES = 3;

export const Route = createFileRoute("/$clinic/pacientes/$patientId/")({
	validateSearch: patientSearchFrom,
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const patientId = params.patientId;
		const [patient, entries, followUps, health, notes, teeth] = await Promise.all([
			getPatientRecord({ data: { clinicSlug, input: { id: patientId } } }),
			getEntriesOf({ data: { clinicSlug, input: { patientId } } }),
			getPatientFollowUps({ data: { clinicSlug, input: { patientId } } }),
			getHealthOf({ data: { clinicSlug, input: { patientId } } }),
			getNotesOf({ data: { clinicSlug, input: { patientId } } }),
			getTeethOf({ data: { clinicSlug, input: { patientId } } }),
		]);
		return { patient, entries, followUps, health, notes, teeth };
	},
	head: ({ match }) => clinicHead("Paciente", match),
	component: PatientPage,
	notFoundComponent: ClinicNotFound,
});

function PatientPage() {
	const { patient, health } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const navigate = useNavigate();
	const { shown, show } = useSearchFilters<PatientSearch>(search, (next) =>
		navigate({
			to: "/$clinic/pacientes/$patientId",
			params: { clinic, patientId: patient.id },
			search: next,
			replace: true,
		}),
	);
	return (
		<section>
			<BackLink to="/$clinic/pacientes" params={{ clinic }}>
				Pacientes
			</BackLink>
			<PageHeader
				title={patient.name}
				description={patient.active ? null : <InactiveBadge active={false} />}
			>
				<Button size="sm" variant="outline" asChild>
					<Link
						to="/$clinic/pacientes/$patientId/editar"
						params={{ clinic, patientId: patient.id }}
					>
						<Pencil aria-hidden="true" />
						Editar cadastro
					</Link>
				</Button>
			</PageHeader>
			<HealthAlerts warnings={health.warnings} />
			<Tabs
				value={shown.tab ?? PATIENT_TABS[0].value}
				onValueChange={(tab) => show({ tab: patientTabFromSearch({ tab }) })}
			>
				<ScrollTabsList aria-label="Áreas do paciente">
					{PATIENT_TABS.map(({ value, label }) => (
						<TabsTrigger key={value} value={value}>
							{label}
						</TabsTrigger>
					))}
				</ScrollTabsList>
				<TabPanel value="resumo" className="mt-4">
					<Summary />
				</TabPanel>
				<TabPanel value="ficha" className="mt-4">
					<HealthFormsPanel
						clinic={clinic}
						patientId={patient.id}
						active={patient.active}
						health={health}
					/>
				</TabPanel>
				<TabPanel value="odontograma" className="mt-4">
					<Odontogram active={patient.active} />
				</TabPanel>
				<TabPanel value="historico" className="mt-4">
					<PatientHistory />
				</TabPanel>
				<TabPanel value="financeiro" className="mt-4">
					<Financial />
				</TabPanel>
			</Tabs>
		</section>
	);
}

/** The registration, where the health form stands, and what is next and latest. */
function Summary() {
	const { patient, entries, followUps, health } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const { today } = useClinicOptions();
	const next = nextOpen(followUps);
	return (
		<div className="flex flex-col gap-6">
			<PatientRegistrationView patient={patient} today={today} />
			<HealthFormCard
				clinic={clinic}
				patientId={patient.id}
				active={patient.active}
				health={health}
			/>
			<FollowUps
				title="Próximo retorno"
				empty="Nenhum retorno em aberto."
				followUps={next ? [next] : []}
			/>
			<Entries
				title="Últimos atendimentos"
				entries={entries.slice(0, LATEST_ENTRIES)}
				hidden={entries.length - LATEST_ENTRIES}
			/>
			<PatientLifecycle clinic={clinic} patient={patient} />
		</div>
	);
}

/** Every entry and every follow-up of the patient. */
function Financial() {
	const { entries, followUps } = Route.useLoaderData();
	return (
		<div className="flex flex-col gap-6">
			<Entries title="Atendimentos" entries={entries} />
			<FollowUps
				title="Retornos"
				empty="Nenhum retorno para este paciente."
				followUps={followUps}
			/>
		</div>
	);
}

/** A heading with the action that adds to its list. */
function ListHeading({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="mb-2 flex items-center justify-between gap-3">
			<h2 className="font-medium">{title}</h2>
			{children}
		</div>
	);
}

type PatientData = ReturnType<typeof Route.useLoaderData>;

function Entries({
	title,
	entries,
	hidden = 0,
}: {
	title: string;
	entries: PatientData["entries"];
	/** How many more there are, on "Financeiro". */
	hidden?: number;
}) {
	const { patient } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	return (
		<section aria-label={title}>
			<ListHeading title={title}>
				{patient.active ? (
					<Button size="sm" variant="outline" asChild>
						<Link
							to="/$clinic/atendimentos/novo"
							params={{ clinic }}
							search={{ patient: patient.id }}
						>
							<Plus aria-hidden="true" />
							Novo atendimento
						</Link>
					</Button>
				) : null}
			</ListHeading>
			{entries.length === 0 ? (
				<EmptyState title="Nenhum atendimento para este paciente." />
			) : (
				<EntryList clinic={clinic} entries={entries} hideWho />
			)}
			{hidden > 0 ? (
				<Link
					to="/$clinic/pacientes/$patientId"
					params={{ clinic, patientId: patient.id }}
					search={{ tab: "financeiro" }}
					className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline"
				>
					Ver todos os atendimentos
				</Link>
			) : null}
		</section>
	);
}

function FollowUps({
	title,
	empty,
	followUps,
}: {
	title: string;
	empty: string;
	followUps: PatientData["followUps"];
}) {
	const { patient } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const dialogs = useFollowUpDialogs(clinic);
	return (
		<section aria-label={title}>
			<ListHeading title={title}>
				{patient.active ? (
					<Button
						size="sm"
						variant="outline"
						onClick={() =>
							dialogs.add({ patientId: patient.id, patientName: patient.name })
						}
					>
						<Plus aria-hidden="true" />
						Novo retorno
					</Button>
				) : null}
			</ListHeading>
			{followUps.length === 0 ? (
				<EmptyState title={empty} />
			) : (
				<FollowUpList
					clinic={clinic}
					followUps={followUps}
					actions={dialogs}
					hidePatient
				/>
			)}
			{dialogs.dialogs}
		</section>
	);
}
