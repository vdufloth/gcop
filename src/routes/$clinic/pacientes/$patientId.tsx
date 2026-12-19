import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BackLink } from "../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../components/clinic-not-found.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { EntryList } from "../../../components/entry-list.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { PatientDialog } from "../../../components/patient-dialog.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { formatDate } from "../../../core/domain/dates.ts";
import { formatPhone } from "../../../core/domain/phone.ts";
import { getEntriesOf } from "../../../server/entries.functions.ts";
import { getPatientRecord } from "../../../server/patients.functions.ts";

export const Route = createFileRoute("/$clinic/pacientes/$patientId")({
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const patientId = params.patientId;
		const [patient, entries] = await Promise.all([
			getPatientRecord({ data: { clinicSlug, input: { id: patientId } } }),
			getEntriesOf({ data: { clinicSlug, input: { patientId } } }),
		]);
		return { patient, entries };
	},
	component: PatientDetail,
	notFoundComponent: RecordNotFound,
});

function RecordNotFound() {
	const { clinic } = Route.useParams();
	return <ClinicNotFound clinic={clinic} />;
}

function PatientDetail() {
	const { patient, entries } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const router = useRouter();
	const [editing, setEditing] = useState(false);

	const fields = [
		{
			label: "Data de nascimento",
			value: patient.birthDate ? formatDate(patient.birthDate) : null,
		},
		{ label: "Responsável", value: patient.guardianName },
		{
			label: "WhatsApp do responsável",
			value: patient.guardianPhone ? formatPhone(patient.guardianPhone) : null,
		},
		{ label: "Observações", value: patient.notes },
	];

	return (
		<section>
			<BackLink to="/$clinic/pacientes" params={{ clinic }}>
				Pacientes
			</BackLink>
			<PageHeader title={patient.name}>
				<Button size="sm" variant="outline" onClick={() => setEditing(true)}>
					<Pencil aria-hidden="true" />
					Editar
				</Button>
			</PageHeader>
			<dl className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
				{fields.map((field) => (
					<div key={field.label} className="min-w-0">
						<dt className="text-sm text-muted-foreground">{field.label}</dt>
						<dd className="mt-0.5 whitespace-pre-wrap break-words">
							{field.value ?? "—"}
						</dd>
					</div>
				))}
			</dl>
			<div className="mt-6 mb-2 flex items-center justify-between gap-3">
				<h2 className="font-medium">Lançamentos</h2>
				<Button size="sm" variant="outline" asChild>
					<Link
						to="/$clinic/lancamentos/novo"
						params={{ clinic }}
						search={{ patient: patient.id }}
					>
						<Plus aria-hidden="true" />
						Novo lançamento
					</Link>
				</Button>
			</div>
			{entries.length === 0 ? (
				<EmptyState title="Nenhum lançamento para este paciente." />
			) : (
				<EntryList clinic={clinic} entries={entries} hideWho />
			)}
			<h2 className="mt-6 mb-2 font-medium">Retornos</h2>
			<EmptyState title="Em breve">Os retornos do paciente aparecerão aqui.</EmptyState>
			<PatientDialog
				clinic={clinic}
				patient={patient}
				open={editing}
				onOpenChange={setEditing}
				onSaved={async () => {
					toast.success("Paciente salvo.");
					await router.invalidate();
				}}
			/>
		</section>
	);
}
