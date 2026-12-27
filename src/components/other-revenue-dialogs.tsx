import { type ReactNode, useState } from "react";
import { formatBRL } from "../core/domain/money.ts";
import {
	markOtherRevenueExpected,
	removeOtherRevenue,
} from "../server/other-revenues.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { type FormExit, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { OtherRevenueDialog } from "./other-revenue-dialog.tsx";
import type { OtherRevenueValues } from "./other-revenue-fields.tsx";
import { ReceiveRevenueDialog } from "./receive-revenue-dialog.tsx";
import { useClinicOptions, useEntryChoices } from "./use-clinic.ts";
import { useSaved } from "./use-saved.ts";

/** Other revenue as the lists show it: what the form needs and who pays. */
export interface OtherRevenueRow extends OtherRevenueValues {
	payerName: string;
}

type Open =
	| { kind: "new"; header?: ReactNode }
	| { kind: "edit" | "receive" | "undo" | "delete"; revenue: OtherRevenueRow }
	| null;

export interface OtherRevenueDialogs {
	/** Opens the new form; `header` goes above its fields. */
	add: (header?: ReactNode) => void;
	edit: (revenue: OtherRevenueRow) => void;
	/** "Recebi": marks expected money as received. */
	receive: (revenue: OtherRevenueRow) => void;
	remove: (revenue: OtherRevenueRow) => void;
	close: () => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

/**
 * State and wiring of the dialogs of other revenue (new, edit, receive, undo,
 * delete), like `useReceiptDialogs` for the payments of an entry.
 *
 * Example: `const revenues = useOtherRevenueDialogs(clinic)`, then
 * `revenues.receive(row)` and `{revenues.dialogs}`.
 */
export function useOtherRevenueDialogs(
	clinic: string,
	{ onClosed }: { onClosed?: () => void } = {},
): OtherRevenueDialogs {
	const reload = useSaved();
	const choices = useEntryChoices();
	const clinicOptions = useClinicOptions();
	const [open, setOpen] = useState<Open>(null);
	const options = {
		...clinicOptions,
		lastPaymentMethodId: choices.read().paymentMethodId,
	};

	function close() {
		setOpen(null);
		onClosed?.();
	}

	async function saved(message: string, paymentMethodId?: string) {
		if (paymentMethodId) choices.remember({ paymentMethodId });
		await reload(message);
	}

	async function remove({ id }: OtherRevenueRow): Promise<SubmitOutcome> {
		const result = await removeOtherRevenue({
			data: { clinicSlug: clinic, input: { id } },
		});
		if (!result.ok) return failureOf(result);
		await saved("Recebimento excluído.");
		return "done";
	}

	async function undo({ id, version }: OtherRevenueRow): Promise<SubmitOutcome> {
		const result = await markOtherRevenueExpected({
			data: { clinicSlug: clinic, input: { id, version } },
		});
		if (!result.ok) return failureOf(result);
		await saved("Voltou para “A receber”.");
		return "done";
	}

	/** From the edit form to what is not an edit. */
	function exitsOf(revenue: OtherRevenueRow): FormExit[] {
		const leave = (kind: "undo" | "delete") => () => setOpen({ kind, revenue });
		const removal = { label: "Excluir…", onLeave: leave("delete") };
		return revenue.date === null
			? [removal]
			: [{ label: "Voltar para a receber…", onLeave: leave("undo") }, removal];
	}

	const shared = { clinic, options, onClose: close, onSaved: saved };
	const dialogs = (
		<>
			{open?.kind === "new" ? (
				<OtherRevenueDialog {...shared} header={open.header} />
			) : null}
			{open?.kind === "edit" ? (
				<OtherRevenueDialog
					{...shared}
					revenue={open.revenue}
					exits={exitsOf(open.revenue)}
				/>
			) : null}
			{open?.kind === "receive" ? (
				<ReceiveRevenueDialog
					{...shared}
					revenue={open.revenue}
					payerName={open.revenue.payerName}
				/>
			) : null}
			<ConfirmDialog
				open={open?.kind === "undo" || open?.kind === "delete"}
				onOpenChange={(next) => {
					if (!next) close();
				}}
				{...confirmationOf(open)}
				onConfirm={async () => {
					if (open?.kind === "undo") return undo(open.revenue);
					if (open?.kind === "delete") return remove(open.revenue);
					return "done";
				}}
			/>
		</>
	);

	return {
		add: (header) => setOpen({ kind: "new", header }),
		edit: (revenue) => setOpen({ kind: "edit", revenue }),
		receive: (revenue) => setOpen({ kind: "receive", revenue }),
		remove: (revenue) => setOpen({ kind: "delete", revenue }),
		close: () => setOpen(null),
		dialogs,
	};
}

/** What the confirmation asks, for undoing or deleting. */
function confirmationOf(open: Open) {
	if (open?.kind === "undo") {
		return {
			title: "Voltar para a receber?",
			description: `${formatBRL(open.revenue.amountCents)} de ${open.revenue.payerName} deixam de contar como recebidos.`,
			confirmLabel: "Voltar para a receber",
			pendingLabel: "Salvando…",
		};
	}
	const revenue = open?.kind === "delete" ? open.revenue : null;
	return {
		title: revenue?.date === null ? "Excluir valor a receber?" : "Excluir recebimento?",
		description: revenue
			? `${formatBRL(revenue.amountCents)} de ${revenue.payerName}. A exclusão não pode ser desfeita.`
			: undefined,
		confirmLabel: "Excluir",
		pendingLabel: "Excluindo…",
	};
}
