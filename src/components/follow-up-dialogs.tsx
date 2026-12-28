import { type ReactNode, useRef, useState } from "react";
import type { IsoDate } from "../core/domain/dates.ts";
import {
	DEFAULT_NEXT_VISIT_MONTHS,
	dueDateAfter,
	dueLine,
	type FollowUpStatus,
} from "../core/domain/follow-up.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { toast } from "../lib/toasts.ts";
import { removeFollowUp } from "../server/follow-ups.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { FollowUpDialog, type FollowUpTarget } from "./follow-up-dialog.tsx";
import type { FollowUpActions } from "./follow-up-list.tsx";
import { useQuickStatus } from "./follow-up-quick-status.ts";
import { failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { useClinicOptions } from "./use-clinic.ts";
import { useSaved } from "./use-saved.ts";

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

/**
 * What follows a save, if anything: the offer of a next return when the
 * patient attended just now. An inactive patient gets no offer: a new
 * follow-up for them would be refused.
 *
 * Example: `nextVisitOffer(followUp, "attended")` → `{ kind: "next", target }`.
 */
export function nextVisitOffer(
	followUp: Pick<
		FollowUpView,
		"status" | "patientId" | "patientName" | "patientActive"
	>,
	status: FollowUpStatus,
): Extract<Open, { kind: "next" }> | null {
	const attendedNow = status === "attended" && followUp.status !== "attended";
	if (!attendedNow || !followUp.patientActive) return null;
	const { patientId, patientName } = followUp;
	return { kind: "next", target: { patientId, patientName } };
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
	const { today } = useClinicOptions();
	const saved = useSaved();
	const quick = useQuickStatus(clinic);
	const [open, setOpen] = useState<Open>(null);
	/** What the edit dialog gives way to when it closes after a save. */
	const afterEdit = useRef<Open>(null);

	async function setStatus(followUp: FollowUpView, status: FollowUpStatus) {
		// "Agendado" needs the day the visit is booked for: ask for it.
		if (status === "scheduled" && followUp.dueDate === null) {
			return setOpen({ kind: "edit", followUp, status });
		}
		if (!(await quick.change(followUp, status))) return;
		const offer = nextVisitOffer(followUp, status);
		// Only an offer opens anything: a dialog opened meanwhile stays as it is.
		if (offer) setOpen(offer);
	}

	async function remove(followUp: FollowUpView): Promise<SubmitOutcome> {
		const result = await removeFollowUp({
			data: { clinicSlug: clinic, input: { id: followUp.id } },
		});
		if (!result.ok) return failureOf(result);
		toast.dismissUndo(followUp.id);
		await saved("Retorno excluído.");
		return "done";
	}

	/** `FormDialog` closes right after a save: the offer takes the dialog's place. */
	function closeEdit() {
		setOpen(afterEdit.current);
		afterEdit.current = null;
	}

	return {
		add: (target) => setOpen({ kind: "new", target }),
		edit: (followUp) => setOpen({ kind: "edit", followUp }),
		remove: (followUp) => setOpen({ kind: "delete", followUp }),
		setStatus,
		pendingIds: quick.pendingIds,
		dialogs: (
			<OpenFollowUpDialog
				clinic={clinic}
				today={today}
				open={open}
				onClose={() => setOpen(null)}
				onCloseEdit={closeEdit}
				onSaved={saved}
				onEdited={(followUp, status) => {
					afterEdit.current = nextVisitOffer(followUp, status);
				}}
				onRemove={remove}
			/>
		),
	};
}

interface OpenFollowUpDialogProps {
	clinic: string;
	today: IsoDate;
	open: Open;
	onClose: () => void;
	onCloseEdit: () => void;
	onSaved: (message: string) => Promise<void>;
	/** An edit was saved with this status (before the screen reloads). */
	onEdited: (followUp: FollowUpView, status: FollowUpStatus) => void;
	onRemove: (followUp: FollowUpView) => Promise<SubmitOutcome>;
}

/** The dialog that is open, if any. */
function OpenFollowUpDialog(props: OpenFollowUpDialogProps) {
	const { clinic, today, open, onClose, onSaved } = props;
	if (open === null) return null;
	if (open.kind === "delete")
		return <DeleteFollowUp {...props} followUp={open.followUp} />;
	if (open.kind === "edit") return <EditFollowUp {...props} edit={open} />;
	if (open.kind === "new") {
		return (
			<FollowUpDialog
				clinic={clinic}
				today={today}
				target={open.target}
				onClose={onClose}
				onSaved={() => onSaved("Retorno criado.")}
			/>
		);
	}
	return (
		<FollowUpDialog
			clinic={clinic}
			today={today}
			target={open.target}
			start={{ dueDate: dueDateAfter(today, DEFAULT_NEXT_VISIT_MONTHS) }}
			title="Agendar o próximo retorno?"
			description="O paciente compareceu. Escolha quando ele deve voltar."
			cancelLabel="Agora não"
			onClose={onClose}
			onSaved={() => onSaved("Próximo retorno criado.")}
		/>
	);
}

function EditFollowUp({
	clinic,
	today,
	edit,
	onCloseEdit,
	onSaved,
	onEdited,
}: OpenFollowUpDialogProps & { edit: Extract<Open, { kind: "edit" }> }) {
	return (
		<FollowUpDialog
			// A reload brings a new version; the form must not keep the old one.
			key={`${edit.followUp.id}-${edit.followUp.version}`}
			clinic={clinic}
			today={today}
			followUp={edit.followUp}
			start={{ status: edit.status }}
			description={
				edit.status === "scheduled"
					? "Informe a data em que o retorno ficou agendado."
					: undefined
			}
			onClose={onCloseEdit}
			onSaved={async ({ status }) => {
				toast.dismissUndo(edit.followUp.id);
				onEdited(edit.followUp, status);
				await onSaved("Retorno salvo.");
			}}
		/>
	);
}

function DeleteFollowUp({
	followUp,
	onClose,
	onRemove,
}: OpenFollowUpDialogProps & { followUp: FollowUpView }) {
	return (
		<ConfirmDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title="Excluir retorno?"
			destructive
			description={`${followUp.patientName} · ${dueLine(followUp)}. A exclusão não pode ser desfeita.`}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			onConfirm={() => onRemove(followUp)}
		/>
	);
}
