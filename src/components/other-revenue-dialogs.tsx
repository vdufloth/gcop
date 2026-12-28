import { type ReactNode, useState } from "react";
import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";
import { counted } from "../core/domain/text.ts";
import type { InvoicedSoFar } from "../core/ports/index.ts";
import {
	markOtherRevenueExpected,
	removeOtherRevenue,
} from "../server/other-revenues.functions.ts";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { type FormExit, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { useInvoiceDialogs } from "./invoice-dialogs.tsx";
import { invoicesExitLabel } from "./invoice-form.ts";
import { OtherRevenueDialog } from "./other-revenue-dialog.tsx";
import type { OtherRevenueValues, ReceivedMoney } from "./other-revenue-fields.tsx";
import { ReceiveRevenueDialog } from "./receive-revenue-dialog.tsx";
import { RevenueInvoicesDialog } from "./revenue-invoices-dialog.tsx";
import { elsewhere, type ListedMonth } from "./saved-elsewhere.ts";
import { useAppointmentChoices, useClinicOptions } from "./use-clinic.ts";
import { useSaved } from "./use-saved.ts";

/** Other revenue as the lists show it: what the form needs and who pays. */
export interface OtherRevenueRow extends OtherRevenueValues {
	payerName: string;
	invoiced: InvoicedSoFar;
}

type Open =
	| { kind: "new"; header?: ReactNode }
	| {
			kind: "edit" | "receive" | "invoices" | "undo" | "delete";
			revenue: OtherRevenueRow;
	  }
	| null;

export interface OtherRevenueDialogs {
	/** Opens the new form; `header` goes above its fields. */
	add: (header?: ReactNode) => void;
	edit: (revenue: OtherRevenueRow) => void;
	/** "Recebi": marks expected money as received. */
	receive: (revenue: OtherRevenueRow) => void;
	remove: (revenue: OtherRevenueRow) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

/**
 * State and wiring of the dialogs of other revenue (new, edit, receive, undo,
 * delete), like `useReceiptDialogs` for the payments of an appointment.
 *
 * Example: `const revenues = useOtherRevenueDialogs(clinic)`, then
 * `revenues.receive(row)` and `{revenues.dialogs}`.
 */
export function useOtherRevenueDialogs(
	clinic: string,
	{ onClosed, listed }: { onClosed?: () => void; listed?: ListedMonth } = {},
): OtherRevenueDialogs {
	const reload = useSaved();
	const choices = useAppointmentChoices();
	const clinicOptions = useClinicOptions();
	const invoices = useInvoiceDialogs(clinic);
	const [open, setOpen] = useState<Open>(null);
	const options = {
		...clinicOptions,
		lastPaymentMethodId: choices.read().paymentMethodId,
	};

	function close() {
		setOpen(null);
		onClosed?.();
	}

	async function saved(message: string, received?: ReceivedMoney) {
		const paymentMethodId = received?.paymentMethodId;
		if (paymentMethodId) choices.remember({ paymentMethodId });
		await reload(message, received && elsewhere(received.date, listed));
	}

	async function remove({
		id,
		version,
		date,
	}: OtherRevenueRow): Promise<SubmitOutcome> {
		const result = await removeOtherRevenue({
			data: { clinicSlug: clinic, input: { id, version } },
		});
		if (!result.ok) return failureOf(result);
		await saved(date === null ? "Valor a receber excluído." : "Recebimento excluído.");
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
		const leave = (kind: "invoices" | "undo" | "delete") => () =>
			setOpen({ kind, revenue });
		const removal = { label: "Excluir…", onLeave: leave("delete") };
		const label = invoicesExitLabel(revenue);
		const invoicing = label ? [{ label, onLeave: leave("invoices") }] : [];
		const undoing =
			revenue.date === null
				? []
				: [{ label: "Voltar para “A receber”…", onLeave: leave("undo") }];
		return [...invoicing, ...undoing, removal];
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
			{open?.kind === "invoices" ? (
				<RevenueInvoicesDialog
					clinic={clinic}
					revenue={open.revenue}
					actions={invoices}
					onClose={close}
				/>
			) : null}
			{invoices.dialogs}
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
		dialogs,
	};
}

/** ", em 15/03/2027", or when it is expected. */
function dateOf({ date, expectedDate }: OtherRevenueRow): string {
	if (date !== null) return `, em ${formatDate(date)}`;
	return expectedDate === null ? "" : `, previsto para ${formatDate(expectedDate)}`;
}

/** Its invoices keep it from being deleted: how many, and where they are. */
function invoicesFirst(revenue: OtherRevenueRow): string {
	const { count } = revenue.invoiced;
	if (count === 0) return "";
	const issued = counted(count, "nota fiscal registrada", "notas fiscais registradas");
	return `Tem ${issued}: exclua antes, em Editar → “${invoicesExitLabel(revenue)}”. `;
}

/** What the confirmation asks, for undoing or deleting. */
function confirmationOf(open: Open) {
	if (open?.kind === "undo") {
		return {
			title: "Voltar para “A receber”?",
			description: `${formatBRL(open.revenue.amountCents)} de ${open.revenue.payerName} deixam de contar como recebidos.`,
			confirmLabel: "Voltar para “A receber”",
			pendingLabel: "Salvando…",
		};
	}
	const revenue = open?.kind === "delete" ? open.revenue : null;
	return {
		title: revenue?.date === null ? "Excluir valor a receber?" : "Excluir recebimento?",
		description: revenue
			? `${formatBRL(revenue.amountCents)} de ${revenue.payerName}${dateOf(revenue)}. ${invoicesFirst(revenue)}A exclusão não pode ser desfeita.`
			: undefined,
		destructive: true,
		confirmLabel: "Excluir",
		pendingLabel: "Excluindo…",
	};
}
