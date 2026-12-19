import { Link } from "@tanstack/react-router";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "../core/domain/dates.ts";
import type { ReceiptBreakdown } from "../core/domain/entry.ts";
import { formatBRL } from "../core/domain/money.ts";
import { removeReceipt } from "../server/receipts.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { entryWhat, entryWho } from "./entry-list.tsx";
import type { SubmitOutcome } from "./form-dialog.tsx";
import type { ReceiptFormValues } from "./receipt-dialog.tsx";
import { Button } from "./ui/button.tsx";

/** What the lists show of a receipt (a subset of the use cases' `ReceiptView`). */
export interface ReceiptRow extends ReceiptFormValues {
	entryId: string;
	breakdown: ReceiptBreakdown;
	entry: {
		patientName: string | null;
		payerName: string | null;
		procedureName: string | null;
		description: string | null;
	};
}

/**
 * Receipts with their cash-basis tax, commission and profit, and the edit and
 * delete buttons. `showEntry` adds who paid and a link to the entry (the
 * monthly list); the entry's own page leaves it out.
 *
 * Example: `<ReceiptList clinic={clinic} receipts={month.receipts} showEntry
 * onEdit={setEditing} onDelete={setDeleting} />`.
 */
export function ReceiptList({
	clinic,
	receipts,
	showEntry = false,
	onEdit,
	onDelete,
}: {
	clinic: string;
	receipts: ReceiptRow[];
	showEntry?: boolean;
	onEdit: (receipt: ReceiptRow) => void;
	onDelete: (receipt: ReceiptRow) => void;
}) {
	return (
		<ul className="divide-y rounded-lg border">
			{receipts.map((receipt) => (
				<li
					key={receipt.id}
					className="flex items-start justify-between gap-2 px-4 py-3"
				>
					<div className="flex min-w-0 flex-col gap-0.5">
						<ReceiptHeadline clinic={clinic} receipt={receipt} showEntry={showEntry} />
						<ReceiptFigures receipt={receipt} />
						{receipt.notes ? (
							<span className="text-sm break-words text-muted-foreground">
								{receipt.notes}
							</span>
						) : null}
					</div>
					<div className="flex shrink-0 flex-col items-end gap-1">
						<span className="font-medium tabular-nums">
							{formatBRL(receipt.amountCents)}
						</span>
						<ReceiptButtons receipt={receipt} onEdit={onEdit} onDelete={onDelete} />
					</div>
				</li>
			))}
		</ul>
	);
}

function ReceiptHeadline({
	clinic,
	receipt,
	showEntry,
}: {
	clinic: string;
	receipt: ReceiptRow;
	showEntry: boolean;
}) {
	const method = receipt.paymentMethodName ?? "Forma não informada";
	if (!showEntry) {
		return (
			<span className="font-medium">
				{formatDate(receipt.date)} · {method}
			</span>
		);
	}
	const details = [formatDate(receipt.date), entryWhat(receipt.entry), method];
	return (
		<>
			<Link
				to="/$clinic/lancamentos/$entryId"
				params={{ clinic, entryId: receipt.entryId }}
				className="truncate font-medium underline-offset-4 hover:underline"
			>
				{entryWho(receipt.entry)}
			</Link>
			<span className="truncate text-sm text-muted-foreground">
				{details.filter(Boolean).join(" · ")}
			</span>
		</>
	);
}

function ReceiptFigures({ receipt }: { receipt: ReceiptRow }) {
	const { taxCents, commissionCents, profitCents } = receipt.breakdown;
	return (
		<span className="text-sm text-muted-foreground tabular-nums">
			Imposto {formatBRL(taxCents)} · Comissão {formatBRL(commissionCents)} · Lucro{" "}
			{formatBRL(profitCents)}
		</span>
	);
}

function ReceiptButtons({
	receipt,
	onEdit,
	onDelete,
}: {
	receipt: ReceiptRow;
	onEdit: (receipt: ReceiptRow) => void;
	onDelete: (receipt: ReceiptRow) => void;
}) {
	const label = `recebimento de ${formatBRL(receipt.amountCents)} em ${formatDate(receipt.date)}`;
	return (
		<span className="flex">
			<Button
				variant="ghost"
				size="icon"
				aria-label={`Editar ${label}`}
				onClick={() => onEdit(receipt)}
			>
				<Pencil aria-hidden="true" />
			</Button>
			<Button
				variant="ghost"
				size="icon"
				aria-label={`Excluir ${label}`}
				onClick={() => onDelete(receipt)}
			>
				<Trash2 aria-hidden="true" />
			</Button>
		</span>
	);
}

/**
 * Confirms and deletes `receipt`; closed while it is null.
 *
 * Example: `<DeleteReceiptDialog clinic={clinic} receipt={deleting}
 * onClose={() => setDeleting(null)} onDeleted={() => router.invalidate()} />`.
 */
export function DeleteReceiptDialog({
	clinic,
	receipt,
	onClose,
	onDeleted,
}: {
	clinic: string;
	receipt: ReceiptRow | null;
	onClose: () => void;
	onDeleted: () => void | Promise<void>;
}) {
	async function remove(): Promise<SubmitOutcome> {
		if (!receipt) return "done";
		const result = await removeReceipt({
			data: { clinicSlug: clinic, input: { id: receipt.id } },
		});
		if (!result.ok) return { error: result.message };
		toast.success("Recebimento excluído.");
		await onDeleted();
		return "done";
	}

	return (
		<ConfirmDialog
			open={receipt !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title="Excluir recebimento?"
			description={
				receipt
					? `${formatBRL(receipt.amountCents)} em ${formatDate(receipt.date)}. O saldo do lançamento volta a subir nesse valor.`
					: undefined
			}
			confirmLabel="Excluir"
			onConfirm={remove}
		/>
	);
}
