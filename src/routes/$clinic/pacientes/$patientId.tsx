import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../components/clinic-not-found.tsx";
import { ConfirmDialog } from "../../../components/confirm-dialog.tsx";
import { EmptyState } from "../../../components/empty-state.tsx";
import { EntryList } from "../../../components/entry-list.tsx";
import { useFollowUpDialogs } from "../../../components/follow-up-dialogs.tsx";
import { FollowUpList } from "../../../components/follow-up-list.tsx";
import { failureOf, type SubmitOutcome } from "../../../components/form-dialog.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { PatientDialog } from "../../../components/patient-dialog.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { formatDate } from "../../../core/domain/dates.ts";
import { formatPhone } from "../../../core/domain/phone.ts";
import { getEntriesOf } from "../../../server/entries.functions.ts";
import { getPatientFollowUps } from "../../../server/follow-ups.functions.ts";
import {
	getPatientRecord,
	removePatient,
	togglePatient,
} from "../../../server/patients.functions.ts";

export const Route = createFileRoute("/$clinic/pacientes/$patientId")({
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const patientId = params.patientId;
		const [patient, entries, followUps] = await Promise.all([
			getPatientRecord({ data: { clinicSlug, input: { id: patientId } } }),
			getEntriesOf({ data: { clinicSlug, input: { patientId } } }),
			getPatientFollowUps({ data: { clinicSlug, input: { patientId } } }),
		]);
		return { patient, entries, followUps };
	},
	component: PatientDetail,
	notFoundComponent: ClinicNotFound,
});

type PatientRecord = Awaited<ReturnType<typeof getPatientRecord>>;

function PatientDetail() {
	const { patient, entries, followUps } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const router = useRouter();
	const followUpDialogs = useFollowUpDialogs(clinic);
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
			<PageHeader
				title={patient.name}
				description={<InactiveBadge active={patient.active} />}
			>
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
			<PatientLifecycle clinic={clinic} patient={patient} />
			<div className="mt-6 mb-2 flex items-center justify-between gap-3">
				<h2 className="font-medium">Lançamentos</h2>
				{patient.active ? (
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
				) : null}
			</div>
			{entries.length === 0 ? (
				<EmptyState title="Nenhum lançamento para este paciente." />
			) : (
				<EntryList clinic={clinic} entries={entries} hideWho />
			)}
			<div className="mt-6 mb-2 flex items-center justify-between gap-3">
				<h2 className="font-medium">Retornos</h2>
				{patient.active ? (
					<Button
						size="sm"
						variant="outline"
						onClick={() =>
							followUpDialogs.add({ patientId: patient.id, patientName: patient.name })
						}
					>
						<Plus aria-hidden="true" />
						Novo retorno
					</Button>
				) : null}
			</div>
			{followUps.length === 0 ? (
				<EmptyState title="Nenhum retorno para este paciente." />
			) : (
				<FollowUpList
					clinic={clinic}
					followUps={followUps}
					actions={followUpDialogs}
					hidePatient
				/>
			)}
			{followUpDialogs.dialogs}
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

/**
 * Deactivate or reactivate, and delete when nothing points to the patient. A
 * patient with entries or follow-ups can only be deactivated: it leaves the
 * pickers and the default list, and its history stays.
 */
function PatientLifecycle({
	clinic,
	patient,
}: {
	clinic: string;
	patient: PatientRecord;
}) {
	const router = useRouter();
	const navigate = useNavigate();
	const [deleting, setDeleting] = useState(false);
	/** Set synchronously: two taps must not send two requests. */
	const toggling = useRef(false);

	async function toggle() {
		if (toggling.current) return;
		toggling.current = true;
		try {
			const result = await togglePatient({
				data: {
					clinicSlug: clinic,
					input: { id: patient.id, active: !patient.active },
				},
			});
			if (!result.ok) return void toast.error(result.message);
			toast.success(patient.active ? "Paciente desativado." : "Paciente reativado.");
			await router.invalidate();
		} catch {
			toast.error("Não foi possível salvar. Tente de novo.");
		} finally {
			toggling.current = false;
		}
	}

	async function remove(): Promise<SubmitOutcome> {
		const result = await removePatient({
			data: { clinicSlug: clinic, input: { id: patient.id } },
		});
		if (!result.ok) return failureOf(result);
		toast.success("Paciente excluído.");
		await navigate({ to: "/$clinic/pacientes", params: { clinic } });
		// After leaving: reloading this page first would answer "not found".
		await router.invalidate();
		return "done";
	}

	return (
		<div className="mt-3 flex flex-wrap items-center gap-2">
			<Button size="sm" variant="outline" onClick={toggle}>
				{patient.active ? "Desativar" : "Reativar"}
			</Button>
			{patient.deletable ? (
				<Button size="sm" variant="outline" onClick={() => setDeleting(true)}>
					<Trash2 aria-hidden="true" />
					Excluir
				</Button>
			) : (
				<p className="text-sm text-muted-foreground">
					Com lançamentos ou retornos, o paciente não pode ser excluído, só desativado.
				</p>
			)}
			<ConfirmDialog
				open={deleting}
				onOpenChange={setDeleting}
				title="Excluir paciente?"
				description="O cadastro não tem lançamentos nem retornos. A exclusão não pode ser desfeita."
				confirmLabel="Excluir"
				pendingLabel="Excluindo…"
				onConfirm={remove}
			/>
		</div>
	);
}
