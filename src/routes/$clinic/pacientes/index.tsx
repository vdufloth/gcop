import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "../../../components/empty-state.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import {
	PatientDialog,
	type SavedPatient,
} from "../../../components/patient-dialog.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { Label } from "../../../components/ui/label.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { formatPhone } from "../../../core/domain/phone.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { findPatients } from "../../../server/patients.functions.ts";
import { usePatientSearch } from "./-patient-search.ts";

export const Route = createFileRoute("/$clinic/pacientes/")({
	// The first page of active patients. Searches run from the page itself
	// (`usePatientSearch`), so no name ever goes to the address.
	loader: ({ params }) =>
		findPatients({ data: { clinicSlug: params.clinic, input: {} } }),
	head: ({ match }) => clinicHead("Pacientes", match.context),
	component: Patients,
});

type PatientRow = Awaited<ReturnType<typeof findPatients>>["patients"][number];

function Patients() {
	const { clinic } = Route.useParams();
	const navigate = useNavigate();
	const list = usePatientSearch(clinic, Route.useLoaderData());
	const [creating, setCreating] = useState(false);
	const searching = list.criteria.query !== "";

	function search(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
		void list.search({ query });
	}

	/** Stays on the list: the next patient is usually registered right after. */
	async function created(patient: SavedPatient) {
		toast.success("Paciente cadastrado.", {
			action: {
				label: "Abrir ficha",
				onClick: () =>
					navigate({
						to: "/$clinic/pacientes/$patientId",
						params: { clinic, patientId: patient.id },
					}),
			},
		});
		await list.refresh();
	}

	return (
		<section>
			<PageHeader title="Pacientes">
				<Button size="sm" onClick={() => setCreating(true)}>
					<Plus aria-hidden="true" />
					Novo paciente
				</Button>
			</PageHeader>
			{/* biome-ignore lint/a11y/useSemanticElements: <search> lacks support in older browsers */}
			<form role="search" className="mb-3 flex gap-2" onSubmit={search}>
				<Input
					name="q"
					type="search"
					placeholder="Buscar por nome"
					aria-label="Buscar paciente por nome"
					maxLength={120}
					autoComplete="off"
				/>
				<Button type="submit" variant="outline">
					<Search aria-hidden="true" />
					Buscar
				</Button>
			</form>
			<div className="mb-4 flex items-center gap-3">
				<Switch
					id="patients-inactive"
					checked={list.criteria.includeInactive}
					onCheckedChange={(includeInactive) => void list.search({ includeInactive })}
				/>
				<Label htmlFor="patients-inactive">Mostrar inativos</Label>
			</div>
			{list.failed ? (
				<p role="alert" className="mb-3 text-sm text-destructive">
					Não foi possível buscar. Tente de novo.
				</p>
			) : null}
			{list.patients.length === 0 ? (
				<EmptyState
					title={
						searching ? "Nenhum paciente encontrado." : "Nenhum paciente cadastrado."
					}
				>
					{searching ? "Confira o nome ou cadastre um novo paciente." : null}
				</EmptyState>
			) : (
				<ul className="divide-y rounded-lg border">
					{list.patients.map((patient) => (
						<PatientItem key={patient.id} clinic={clinic} patient={patient} />
					))}
				</ul>
			)}
			{list.hasMore ? (
				<p className="mt-3 text-sm text-muted-foreground">
					Mostrando os primeiros {list.patients.length} pacientes. Busque pelo nome para
					encontrar os demais.
				</p>
			) : null}
			<PatientDialog
				clinic={clinic}
				open={creating}
				onOpenChange={setCreating}
				onSaved={created}
			/>
		</section>
	);
}

function PatientItem({ clinic, patient }: { clinic: string; patient: PatientRow }) {
	const guardian = [
		patient.guardianName,
		patient.guardianPhone && formatPhone(patient.guardianPhone),
	].filter(Boolean);
	return (
		<li>
			<Link
				to="/$clinic/pacientes/$patientId"
				params={{ clinic, patientId: patient.id }}
				preload={false}
				className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2 hover:bg-accent"
			>
				<span className="flex min-w-0 flex-wrap items-center gap-2 font-medium break-words">
					{patient.name}
					<InactiveBadge active={patient.active} />
				</span>
				{guardian.length > 0 ? (
					<span className="text-sm break-words text-muted-foreground">
						{guardian.join(" · ")}
					</span>
				) : null}
			</Link>
		</li>
	);
}
