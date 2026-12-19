import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";
import { removeReceipt } from "../server/receipts.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { entryWho } from "./entry-list.tsx";
import { failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { ReceiptDialog } from "./receipt-dialog.tsx";
import type { ReceiptRow } from "./receipt-list.tsx";
import type { ReceiptTarget } from "./receipt-target.tsx";
import { useClinicOptions, useEntryChoices } from "./use-clinic.ts";

/**
 * The entry of a listed receipt as a target for editing it: the receipt's own
 * amount goes back into the balance.
 *
 * Example: a receipt of 100,00 on an entry of 400,00 with 150,00 received →
 * `balanceCents: 35_000`.
 */
export function editTargetOf(receipt: ReceiptRow): ReceiptTarget {
	const { entry } = receipt;
	return {
		id: receipt.entryId,
		who: entryWho(entry),
		date: entry.date,
		balanceCents: entry.amountCents - entry.receivedCents + receipt.amountCents,
	};
}

type Open =
	| { kind: "new"; target: ReceiptTarget | undefined }
	| { kind: "edit"; receipt: ReceiptRow }
	| { kind: "delete"; receipt: ReceiptRow }
	| null;

export interface ReceiptDialogs {
	/** Opens "registrar recebimento"; without a target the dialog asks for the entry. */
	add: (target?: ReceiptTarget) => void;
	edit: (receipt: ReceiptRow) => void;
	remove: (receipt: ReceiptRow) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

/**
 * State and wiring of the receipt dialogs (new, edit, delete) for a screen
 * that lists receipts: which one is open, reloading the screen after a change,
 * the toast, and remembering the payment method. `startAdding` opens the new
 * receipt dialog right away and `onClosed` runs whenever a dialog closes (the
 * receipts list uses both for its `?new=true` shortcut).
 *
 * Example: `const receipts = useReceiptDialogs(clinic);` then `<Button
 * onClick={() => receipts.add(target)}>…</Button>` and `{receipts.dialogs}`.
 */
export function useReceiptDialogs(
	clinic: string,
	{
		startAdding = false,
		onClosed,
	}: { startAdding?: boolean; onClosed?: () => void } = {},
): ReceiptDialogs {
	const router = useRouter();
	const options = useClinicOptions();
	const choices = useEntryChoices();
	const [open, setOpen] = useState<Open>(
		startAdding ? { kind: "new", target: undefined } : null,
	);

	function close() {
		setOpen(null);
		onClosed?.();
	}

	async function saved(message: string, paymentMethodId?: string) {
		if (paymentMethodId) choices.remember({ paymentMethodId });
		toast.success(message);
		await router.invalidate();
	}

	async function remove(receipt: ReceiptRow): Promise<SubmitOutcome> {
		const result = await removeReceipt({
			data: { clinicSlug: clinic, input: { id: receipt.id } },
		});
		if (!result.ok) return failureOf(result);
		await saved("Recebimento excluído.");
		return "done";
	}

	const editing = open?.kind === "edit" ? open.receipt : undefined;
	const deleting = open?.kind === "delete" ? open.receipt : null;
	const dialogs = (
		<>
			{open?.kind === "new" || editing ? (
				<ReceiptDialog
					clinic={clinic}
					options={{ ...options, lastPaymentMethodId: choices.read().paymentMethodId }}
					entry={
						editing
							? editTargetOf(editing)
							: open?.kind === "new"
								? open.target
								: undefined
					}
					receipt={editing}
					onClose={close}
					onSaved={({ paymentMethodId }) =>
						saved(
							editing ? "Recebimento salvo." : "Recebimento registrado.",
							editing ? undefined : paymentMethodId,
						)
					}
				/>
			) : null}
			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(next) => {
					if (!next) close();
				}}
				title="Excluir recebimento?"
				description={
					deleting
						? `${formatBRL(deleting.amountCents)} em ${formatDate(deleting.date)}. O saldo do lançamento volta a subir nesse valor.`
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
		edit: (receipt) => setOpen({ kind: "edit", receipt }),
		remove: (receipt) => setOpen({ kind: "delete", receipt }),
		dialogs,
	};
}
