import { Link } from "@tanstack/react-router";
import { Pencil, Trash2 } from "lucide-react";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import type { ReceiptBreakdown } from "../core/domain/entry.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import { entryWhat, entryWho } from "./entry-list.tsx";
import type { ReceiptFormValues } from "./receipt-dialog.tsx";
import { Button } from "./ui/button.tsx";

/**
 * What the lists show of a receipt (a subset of the use cases' `ReceiptView`).
 * It carries what the edit dialog needs of the entry, so opening it takes no
 * round trip.
 */
export interface ReceiptRow extends ReceiptFormValues {
	entryId: string;
	breakdown: ReceiptBreakdown;
	entry: {
		date: IsoDate;
		amountCents: Cents;
		/** Everything received for the entry, this receipt included. */
		receivedCents: Cents;
		patientName: string | null;
		payerName: string | null;
		procedureName: string | null;
		description: string | null;
	};
}

/**
 * Receipts with their cash-basis tax, commission and profit, and the edit and
 * delete buttons. `showEntry` adds who paid and a link to the entry (the
 * monthly list on phones; wide screens get `ReceiptTable`); the entry's own
 * page leaves it out.
 *
 * Example: `<ReceiptList clinic={clinic} receipts={month.receipts} showEntry
 * onEdit={dialogs.edit} onDelete={dialogs.remove} />`.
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

/** The payment method of a receipt, or that none was given. */
export function methodText(receipt: Pick<ReceiptRow, "paymentMethodName">): string {
	return receipt.paymentMethodName ?? "Forma não informada";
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
	const method = methodText(receipt);
	if (!showEntry) {
		return (
			<span className="font-medium break-words">
				{formatDate(receipt.date)} · {method}
			</span>
		);
	}
	const details = [formatDate(receipt.date), entryWhat(receipt.entry)];
	return (
		<>
			<Link
				to="/$clinic/lancamentos/$entryId"
				params={{ clinic, entryId: receipt.entryId }}
				preload={false}
				className="font-medium break-words underline-offset-4 hover:underline"
			>
				{entryWho(receipt.entry)}
			</Link>
			<span className="text-sm break-words text-muted-foreground">
				{details.filter(Boolean).join(" · ")}
			</span>
			{/* On its own line: the payment method is never cut on a phone. */}
			<span className="text-sm break-words">{method}</span>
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

/** Edit and delete, each named after the receipt for screen readers. */
export function ReceiptButtons({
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
