import type { ReactNode } from "react";
import { FormDialog, type SubmitOutcome } from "./form-dialog.tsx";

/**
 * Asks before something that cannot be undone. `description` says what will be
 * lost (whose it is, the date, the amount); `destructive` for what is deleted,
 * removed or thrown away, never for what can be done again. `onConfirm` answers like a form
 * submit: "done" closes, an error stays open and is shown.
 *
 * Example: `<ConfirmDialog open={asking} onOpenChange={setAsking} title="Excluir
 * recebimento?" destructive confirmLabel="Excluir" pendingLabel="Excluindo…" onConfirm={remove} />`.
 */
export function ConfirmDialog({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel,
	pendingLabel = "Aguarde…",
	destructive = false,
	onConfirm,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: ReactNode;
	confirmLabel: string;
	/** On the confirm button while it runs ("Excluindo…"). */
	pendingLabel?: string;
	/** The confirm button in the danger colour. */
	destructive?: boolean;
	onConfirm: () => Promise<SubmitOutcome>;
}) {
	return (
		<FormDialog
			open={open}
			onOpenChange={onOpenChange}
			title={title}
			description={description}
			submitLabel={confirmLabel}
			pendingLabel={pendingLabel}
			destructive={destructive}
			failureMessage="Não foi possível concluir. Tente de novo."
			onSubmit={onConfirm}
		>
			{null}
		</FormDialog>
	);
}

/**
 * Says why something cannot be done, with nothing to confirm: only "Fechar".
 *
 * Example: `<NoticeDialog open={blocked} onOpenChange={setBlocked} title="Este
 * atendimento não pode ser excluído" description="Ele tem 2 recebimentos." />`.
 */
export function NoticeDialog({
	open,
	onOpenChange,
	title,
	description,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: ReactNode;
}) {
	return (
		<FormDialog
			open={open}
			onOpenChange={onOpenChange}
			title={title}
			description={description}
			hideSubmit
			cancelLabel="Fechar"
			onSubmit={async () => "done"}
		>
			{null}
		</FormDialog>
	);
}
