import type { ReactNode } from "react";
import { FormDialog, type SubmitOutcome } from "./form-dialog.tsx";

/**
 * Asks before something that cannot be undone. `onConfirm` answers like a form
 * submit: "done" closes, an error stays open and is shown.
 *
 * Example: `<ConfirmDialog open={asking} onOpenChange={setAsking} title="Excluir
 * recebimento?" confirmLabel="Excluir" onConfirm={remove} />`.
 */
export function ConfirmDialog({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel,
	onConfirm,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: ReactNode;
	confirmLabel: string;
	onConfirm: () => Promise<SubmitOutcome>;
}) {
	return (
		<FormDialog
			open={open}
			onOpenChange={onOpenChange}
			title={title}
			description={description}
			submitLabel={confirmLabel}
			onSubmit={onConfirm}
		>
			{null}
		</FormDialog>
	);
}
