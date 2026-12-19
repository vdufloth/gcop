import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "sonner";
import {
	DEFAULT_NEXT_VISIT_MONTHS,
	dueDateAfter,
	FOLLOW_UP_STATUS_LABELS,
	type FollowUpStatus,
} from "../core/domain/follow-up.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { removeFollowUp, saveFollowUp } from "../server/follow-ups.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { FollowUpDialog, type FollowUpTarget } from "./follow-up-dialog.tsx";
import { dueLine, type FollowUpActions } from "./follow-up-list.tsx";
import { failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { useClinicOptions } from "./use-clinic.ts";

type Open =
	| { kind: "new"; target: FollowUpTarget | undefined }
	| { kind: "edit"; followUp: FollowUpView; status?: FollowUpStatus }
	| { kind: "delete"; followUp: FollowUpView }
	/** After "Compareceu": offers to plan the patient's next return. */
	| { kind: "next"; target: FollowUpTarget }
	| null;

export interface FollowUpDialogs extends FollowUpActions {
	/** Opens "novo retorno"; without a target the dialog asks for the patient. */
	add: (target?: FollowUpTarget) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

function nextTargetOf(followUp: FollowUpView): FollowUpTarget {
	return { patientId: followUp.patientId, patientName: followUp.patientName };
}

/**
 * State and wiring of the follow-up dialogs (new, edit, delete, next return)
 * and of the one-tap status change, for any screen that lists follow-ups:
 * which dialog is open, reloading the screen after a change and the toast.
 * Marking "Compareceu" opens the offer to plan the next return, six months
 * ahead unless changed.
 *
 * Example: `const followUps = useFollowUpDialogs(clinic);` then `<FollowUpList
 * actions={followUps} … />`, `<Button onClick={() => followUps.add()}>` and
 * `{followUps.dialogs}`.
 */
export function useFollowUpDialogs(clinic: string): FollowUpDialogs {
	const router = useRouter();
	const { today } = useClinicOptions();
	const [open, setOpen] = useState<Open>(null);
	/** Set synchronously: two taps must not send two status changes. */
	const changing = useRef(false);
	/** What the edit dialog gives way to when it closes after a save. */
	const afterEdit = useRef<Open>(null);

	async function saved(message: string) {
		toast.success(message);
		await router.invalidate();
	}

	/** What follows a save: the offer of a next return when the patient attended. */
	function offerAfter(followUp: FollowUpView, status: FollowUpStatus): Open {
		const attendedNow = status === "attended" && followUp.status !== "attended";
		return attendedNow ? { kind: "next", target: nextTargetOf(followUp) } : null;
	}

	async function changeStatus(followUp: FollowUpView, status: FollowUpStatus) {
		const { id, version, dueDate, notes } = followUp;
		const input = { id, version, dueDate, notes, status };
		const result = await saveFollowUp({ data: { clinicSlug: clinic, input } });
		if (!result.ok) {
			toast.error(result.message);
			// Someone else changed it: show what is there now.
			if (result.code === "conflict") await router.invalidate();
			return;
		}
		await saved(`Retorno marcado como “${FOLLOW_UP_STATUS_LABELS[status]}”.`);
		setOpen(offerAfter(followUp, status));
	}

	async function setStatus(followUp: FollowUpView, status: FollowUpStatus) {
		// "Agendado" needs the day the visit is booked for: ask for it.
		if (status === "scheduled" && followUp.dueDate === null) {
			return setOpen({ kind: "edit", followUp, status });
		}
		if (changing.current) return;
		changing.current = true;
		try {
			await changeStatus(followUp, status);
		} catch {
			toast.error("Não foi possível salvar. Tente de novo.");
		} finally {
			changing.current = false;
		}
	}

	async function remove(followUp: FollowUpView): Promise<SubmitOutcome> {
		const result = await removeFollowUp({
			data: { clinicSlug: clinic, input: { id: followUp.id } },
		});
		if (!result.ok) return failureOf(result);
		await saved("Retorno excluído.");
		return "done";
	}

	const close = () => setOpen(null);
	/** `FormDialog` closes right after a save: the offer takes the dialog's place. */
	function closeEdit() {
		setOpen(afterEdit.current);
		afterEdit.current = null;
	}
	const deleting = open?.kind === "delete" ? open.followUp : null;
	const dialogs = (
		<>
			{open?.kind === "new" ? (
				<FollowUpDialog
					clinic={clinic}
					today={today}
					target={open.target}
					onClose={close}
					onSaved={() => saved("Retorno criado.")}
				/>
			) : null}
			{open?.kind === "edit" ? (
				<FollowUpDialog
					// A reload brings a new version; the form must not keep the old one.
					key={`${open.followUp.id}-${open.followUp.version}`}
					clinic={clinic}
					today={today}
					followUp={open.followUp}
					start={{ status: open.status }}
					description={
						open.status === "scheduled"
							? "Informe a data em que o retorno ficou agendado."
							: undefined
					}
					onClose={closeEdit}
					onSaved={async ({ status }) => {
						afterEdit.current = offerAfter(open.followUp, status);
						await saved("Retorno salvo.");
					}}
				/>
			) : null}
			{open?.kind === "next" ? (
				<FollowUpDialog
					clinic={clinic}
					today={today}
					target={open.target}
					start={{ dueDate: dueDateAfter(today, DEFAULT_NEXT_VISIT_MONTHS) }}
					title="Agendar o próximo retorno?"
					description="O paciente compareceu. Escolha quando ele deve voltar."
					cancelLabel="Agora não"
					onClose={close}
					onSaved={() => saved("Próximo retorno criado.")}
				/>
			) : null}
			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(next) => {
					if (!next) close();
				}}
				title="Excluir retorno?"
				description={
					deleting
						? `${deleting.patientName} · ${dueLine(deleting)}. A exclusão não pode ser desfeita.`
						: undefined
				}
				confirmLabel="Excluir"
				pendingLabel="Excluindo…"
				onConfirm={async () => (deleting ? remove(deleting) : "done")}
			/>
		</>
	);

	return {
		add: (target) => setOpen({ kind: "new", target }),
		edit: (followUp) => setOpen({ kind: "edit", followUp }),
		remove: (followUp) => setOpen({ kind: "delete", followUp }),
		setStatus,
		dialogs,
	};
}
