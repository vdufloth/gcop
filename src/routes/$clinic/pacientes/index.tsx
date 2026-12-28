import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { EmptyState } from "../../../components/empty-state.tsx";
import type { PatientIdentity } from "../../../components/homonym-warning.tsx";
import { LoadMore } from "../../../components/load-more.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { PatientDialog } from "../../../components/patient-dialog.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { Label } from "../../../components/ui/label.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import {
	newFromSearch,
	useFormShortcut,
	useNewRequested,
} from "../../../components/use-form-shortcut.ts";
import { counted } from "../../../core/domain/text.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { toast } from "../../../lib/toasts.ts";
import { findPatients } from "../../../server/patients.functions.ts";
import { PatientRows } from "./-patient-rows.tsx";
import { usePatientSearch } from "./-patient-search.ts";

interface PatientsSearch {
	/** Opens the "novo paciente" dialog (the "+" of the bottom bar). */
	new?: boolean;
}

export const Route = createFileRoute("/$clinic/pacientes/")({
	validateSearch: (search: Record<string, unknown>): PatientsSearch => ({
		new: newFromSearch(search),
	}),
	// The first page of active patients. Searches and the next pages run from
	// the page itself (`usePatientSearch`), so no name ever goes to the address.
	loader: ({ params }) =>
		findPatients({ data: { clinicSlug: params.clinic, input: {} } }),
	head: ({ match }) => clinicHead("Pacientes", match),
	component: Patients,
});

function Patients() {
	const { clinic } = Route.useParams();
	const navigate = useNavigate();
	const list = usePatientSearch(clinic, Route.useLoaderData());
	const { today } = useClinicOptions();
	const newRequested = useNewRequested();
	const [creating, setCreating] = useState(false);
	useFormShortcut(newRequested, () => setCreating(true));
	const searching = list.criteria.query !== "";

	function search(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
		void list.search({ query });
	}

	function changeCreating(open: boolean) {
		setCreating(open);
		// Drops `?new=true`, so a reload does not open the dialog again.
		if (!open && newRequested) {
			void navigate({
				to: "/$clinic/pacientes",
				params: { clinic },
				search: {},
				replace: true,
			});
		}
	}

	/** Stays on the list: the next patient is usually registered right after. */
	async function created(patient: PatientIdentity) {
		await list.refresh();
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
			<form method="post" role="search" className="mb-3 flex gap-2" onSubmit={search}>
				<Input
					name="q"
					type="search"
					placeholder="Buscar por nome do paciente ou do responsável"
					aria-label="Buscar paciente por nome ou responsável"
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
			{list.failure ? (
				<p role="alert" className="mb-3 text-sm text-destructive">
					{list.failure}
				</p>
			) : null}
			{list.isOutdated ? null : list.patients.length === 0 ? (
				<EmptyState
					title={
						searching ? "Nenhum paciente encontrado." : "Nenhum paciente cadastrado."
					}
				>
					{searching ? "Confira o nome ou cadastre um novo paciente." : null}
				</EmptyState>
			) : (
				<PatientRows clinic={clinic} patients={list.patients} today={today} />
			)}
			{list.hasMore && !list.isOutdated ? (
				<div className="mt-3">
					<LoadMore
						shownText={`Mostrando ${counted(list.patients.length, "paciente", "pacientes")}; há mais.`}
						onLoadMore={() => void list.loadMore()}
						busy={list.loadingMore}
					/>
				</div>
			) : null}
			<PatientDialog
				clinic={clinic}
				open={creating}
				onOpenChange={changeCreating}
				onSaved={created}
			/>
		</section>
	);
}
