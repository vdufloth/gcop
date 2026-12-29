import { useRouter } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ConfirmDialog } from "../../../../components/confirm-dialog.tsx";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../../components/form-dialog.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useLeaveSaved } from "../../../../components/use-leave-form.ts";
import { SAVE_FAILED } from "../../../../components/use-one-tap.ts";
import { counted } from "../../../../core/domain/text.ts";
import type { PatientDetail } from "../../../../core/use-cases/patients.ts";
import { failureText } from "../../../../lib/session-gate.ts";
import { toast } from "../../../../lib/toasts.ts";
import { removePatient, togglePatient } from "../../../../server/patients.functions.ts";
import { toggledMessage } from "../-patient-labels.ts";

/**
 * Deactivate or reactivate, and delete when nothing points to the patient. A
 * patient with appointments, follow-ups or health forms can only be deactivated: it leaves the
 * pickers and the default list, and its history stays.
 */
export function PatientLifecycle({
	clinic,
	patient,
}: {
	clinic: string;
	patient: PatientDetail;
}) {
	const router = useRouter();
	const leaveDeleted = useLeaveSaved();
	const [deleting, setDeleting] = useState(false);
	const [deactivating, setDeactivating] = useState(false);
	/** Set synchronously: two taps must not send two requests. */
	const toggling = useRef(false);

	/** Sends the change; answers the server's refusal, if any. */
	async function setActive(active: boolean, closeFollowUps = false) {
		const input = { id: patient.id, active, closeFollowUps };
		const result = await togglePatient({ data: { clinicSlug: clinic, input } });
		if (!result.ok) return result;
		await router.invalidate();
		toast.success(toggledMessage(active, result.value.closedFollowUps));
		return result;
	}

	async function toggle() {
		// Open follow-ups: ask what becomes of them before deactivating.
		if (patient.active && patient.openFollowUps > 0) return setDeactivating(true);
		if (toggling.current) return;
		toggling.current = true;
		try {
			const result = await setActive(!patient.active);
			if (!result.ok) toast.error(result.message);
		} catch (error) {
			toast.error(failureText(error, SAVE_FAILED));
		} finally {
			toggling.current = false;
		}
	}

	async function deactivate(form: FormData): Promise<SubmitOutcome> {
		const result = await setActive(false, form.get("closeFollowUps") === "on");
		return result.ok ? "done" : failureOf(result);
	}

	async function remove(): Promise<SubmitOutcome> {
		const result = await removePatient({
			data: { clinicSlug: clinic, input: { id: patient.id } },
		});
		if (!result.ok) return failureOf(result);
		await leaveDeleted({ to: "/$clinic/pacientes", params: { clinic } });
		// After leaving: reloading this page first would answer "not found".
		await router.invalidate();
		toast.success("Paciente excluído.");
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
					Com atendimentos, retornos, fichas de saúde, anotações clínicas ou
					odontograma, o paciente não pode ser excluído, só desativado.
				</p>
			)}
			<DeactivateDialog
				open={deactivating}
				onOpenChange={setDeactivating}
				openFollowUps={patient.openFollowUps}
				onSubmit={deactivate}
			/>
			<ConfirmDialog
				open={deleting}
				onOpenChange={setDeleting}
				title="Excluir paciente?"
				destructive
				description={`${patient.name}. O cadastro não tem atendimentos, retornos, fichas de saúde, anotações clínicas nem odontograma. A exclusão não pode ser desfeita.`}
				confirmLabel="Excluir"
				pendingLabel="Excluindo…"
				onConfirm={remove}
			/>
		</div>
	);
}

/**
 * Deactivating a patient who still has open follow-ups: says how many and
 * offers to close them as "Desistiu" along with it. Unless asked, they stay
 * open (and show the patient as inactive in the lists).
 */
function DeactivateDialog({
	open,
	onOpenChange,
	openFollowUps,
	onSubmit,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	openFollowUps: number;
	onSubmit: (form: FormData) => Promise<SubmitOutcome>;
}) {
	const followUps = counted(openFollowUps, "retorno em aberto", "retornos em aberto");
	return (
		<FormDialog
			open={open}
			onOpenChange={onOpenChange}
			title="Desativar paciente?"
			description={`Este paciente tem ${followUps}. Desativado, ele sai das buscas e não recebe novos atendimentos nem retornos; o histórico fica.`}
			submitLabel="Desativar"
			pendingLabel="Desativando…"
			onSubmit={onSubmit}
		>
			<label className="flex min-h-10 items-start gap-3 text-sm">
				<input type="checkbox" name="closeFollowUps" className="mt-0.5 size-5" />
				<span>
					Marcar {openFollowUps === 1 ? "o retorno em aberto" : `os ${followUps}`} como
					“Desistiu”
					<span className="block text-muted-foreground">
						Sem marcar, {openFollowUps === 1 ? "ele continua" : "eles continuam"} em
						Retornos, com o paciente indicado como inativo.
					</span>
				</span>
			</label>
		</FormDialog>
	);
}
