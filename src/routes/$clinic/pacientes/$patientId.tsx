import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "../../../components/empty-state.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { PatientDialog } from "../../../components/patient-dialog.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { formatDate } from "../../../core/domain/dates.ts";
import { formatPhone } from "../../../core/domain/phone.ts";
import { getPatientRecord } from "../../../server/patients.functions.ts";

export const Route = createFileRoute("/$clinic/pacientes/$patientId")({
	loader: ({ params }) =>
		getPatientRecord({
			data: { clinicSlug: params.clinic, input: { id: params.patientId } },
		}),
	component: PatientDetail,
});

function PatientDetail() {
	const patient = Route.useLoaderData();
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
			<Link
				to="/$clinic/pacientes"
				params={{ clinic }}
				className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
			>
				<ArrowLeft aria-hidden="true" className="size-4" />
				Pacientes
			</Link>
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
			<h2 className="mt-6 mb-2 font-medium">Lançamentos</h2>
			<EmptyState title="Em breve">
				O histórico de lançamentos do paciente aparecerá aqui.
			</EmptyState>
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
