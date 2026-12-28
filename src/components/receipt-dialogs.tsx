import { type ReactNode, useState } from "react";
import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";
import type { ReceiptSource } from "../core/ports/index.ts";
import { removeReceipt } from "../server/receipts.functions.ts";
import { ChoiceChips } from "./choice-chips.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { failureOf, type SubmitOutcome, useLeaveForm } from "./form-dialog.tsx";
import {
	type OtherRevenueDialogs,
	type OtherRevenueRow,
	useOtherRevenueDialogs,
} from "./other-revenue-dialogs.tsx";
import { ReceiptDialog } from "./receipt-dialog.tsx";
import type { ReceiptRow } from "./receipt-list.tsx";
import { receiptWho } from "./receipt-source.ts";
import type { ReceiptTarget } from "./receipt-target.tsx";
import { elsewhere, type ListedMonth } from "./saved-elsewhere.ts";
import { useAppointmentChoices, useClinicOptions } from "./use-clinic.ts";
import { useFormShortcut } from "./use-form-shortcut.ts";
import { useSaved } from "./use-saved.ts";

const NEW_SOURCES: { value: ReceiptSource["of"]; label: string }[] = [
	{ value: "appointment", label: "Atendimento" },
	{ value: "other", label: "Outra receita" },
];

type AppointmentSource = Extract<ReceiptRow["source"], { of: "appointment" }>;

/** The appointment of the receipt being edited: the receipt's own amount goes back into the balance. */
function editTargetOf(receipt: ReceiptRow, source: AppointmentSource): ReceiptTarget {
	const { appointment, appointmentId } = source;
	return {
		id: appointmentId,
		who: appointment.patientName,
		date: appointment.date,
		balanceCents:
			appointment.amountCents - appointment.receivedCents + receipt.amountCents,
	};
}

/** A listed receipt of other revenue, as its dialogs take it; null when it pays an appointment. */
function otherRevenueOf({ source, ...receipt }: ReceiptRow): OtherRevenueRow | null {
	if (source.of === "appointment") return null;
	const { of: _of, ...revenue } = source;
	return { ...receipt, ...revenue };
}

type Open =
	| { kind: "new"; target: ReceiptTarget | undefined }
	| { kind: "edit"; receipt: ReceiptRow }
	| { kind: "delete"; receipt: ReceiptRow }
	| null;

/** "Recebimento de": inside the form it is part of, which it leaves when changed. */
function SourceChoice({
	chosen,
	onSwap,
}: {
	chosen: ReceiptSource["of"];
	onSwap: () => void;
}) {
	const leave = useLeaveForm();
	return (
		<ChoiceChips
			legend="Recebimento de"
			choices={NEW_SOURCES}
			isOn={(value) => value === chosen}
			onPick={(value) => {
				if (value !== chosen) leave(onSwap);
			}}
		/>
	);
}

export interface ReceiptDialogs {
	/** Opens "registrar recebimento"; without a target the dialog asks where the money comes from. */
	add: (target?: ReceiptTarget) => void;
	edit: (receipt: ReceiptRow) => void;
	remove: (receipt: ReceiptRow) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
	/** The dialogs of other revenue, for the lists of what is still expected. */
	revenues: OtherRevenueDialogs;
}

/**
 * State and wiring of the receipt dialogs (new, edit, delete) for a screen
 * that lists receipts: which one is open, reloading the screen after a change,
 * the toast, and remembering the payment method. `addRequested` opens the new
 * receipt dialog when it is, or becomes, true and `onClosed` runs whenever a
 * dialog closes (the receipts list uses both for its `?new=true` shortcut). `listed`: the month the
 * screen lists; what is saved in another one is said, with a way there.
 *
 * Example: `const receipts = useReceiptDialogs(clinic);` then `<Button
 * onClick={() => receipts.add(target)}>…</Button>` and `{receipts.dialogs}`.
 */
export function useReceiptDialogs(
	clinic: string,
	{
		addRequested = false,
		onClosed,
		listed,
	}: {
		addRequested?: boolean;
		onClosed?: () => void;
		listed?: ListedMonth;
	} = {},
): ReceiptDialogs {
	const reload = useSaved();
	const options = useClinicOptions();
	const choices = useAppointmentChoices();
	const [open, setOpen] = useState<Open>(null);
	useFormShortcut(addRequested, () => setOpen({ kind: "new", target: undefined }));

	const revenues = useOtherRevenueDialogs(clinic, { onClosed, listed });

	/** Where new money comes from; choosing the other one swaps the form. */
	function sourceChoice(chosen: ReceiptSource["of"]) {
		const swap = () => {
			if (chosen === "appointment") return revenues.add(sourceChoice("other"));
			setOpen({ kind: "new", target: undefined });
		};
		return <SourceChoice chosen={chosen} onSwap={swap} />;
	}

	function close() {
		setOpen(null);
		onClosed?.();
	}

	async function remove(receipt: ReceiptRow): Promise<SubmitOutcome> {
		const result = await removeReceipt({
			data: { clinicSlug: clinic, input: { id: receipt.id } },
		});
		if (!result.ok) return failureOf(result);
		await reload("Recebimento excluído.");
		return "done";
	}

	const editing = open?.kind === "edit" ? open.receipt : undefined;
	const newTarget = open?.kind === "new" ? open.target : undefined;
	const deleting = open?.kind === "delete" ? open.receipt : null;
	const dialogs = (
		<>
			{open?.kind === "new" || editing ? (
				<ReceiptDialog
					clinic={clinic}
					options={{ ...options, lastPaymentMethodId: choices.read().paymentMethodId }}
					appointment={
						editing && editing.source.of === "appointment"
							? editTargetOf(editing, editing.source)
							: newTarget
					}
					receipt={editing}
					header={editing || newTarget ? undefined : sourceChoice("appointment")}
					onClose={close}
					onSaved={async ({ date, paymentMethodId }) => {
						if (!editing && paymentMethodId) choices.remember({ paymentMethodId });
						await reload(
							editing ? "Recebimento salvo." : "Recebimento registrado.",
							elsewhere(date, listed),
						);
					}}
				/>
			) : null}
			<ConfirmDialog
				open={deleting !== null}
				onOpenChange={(next) => {
					if (!next) close();
				}}
				title="Excluir recebimento?"
				destructive
				description={
					deleting
						? `${formatBRL(deleting.amountCents)} de ${receiptWho(deleting.source)}, em ${formatDate(deleting.date)}. O saldo do atendimento volta a subir nesse valor. Se há nota fiscal, ela continua registrada.`
						: undefined
				}
				confirmLabel="Excluir"
				pendingLabel="Excluindo…"
				onConfirm={async () => (deleting ? remove(deleting) : "done")}
			/>
			{revenues.dialogs}
		</>
	);

	return {
		add: (target) => setOpen({ kind: "new", target }),
		edit: (receipt) => {
			const other = otherRevenueOf(receipt);
			if (other) return revenues.edit(other);
			setOpen({ kind: "edit", receipt });
		},
		remove: (receipt) => {
			const other = otherRevenueOf(receipt);
			if (other) return revenues.remove(other);
			setOpen({ kind: "delete", receipt });
		},
		dialogs,
		revenues,
	};
}
