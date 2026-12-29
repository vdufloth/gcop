import { Check, Pencil } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { ConfirmDialog } from "../../../../components/confirm-dialog.tsx";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../../components/form-dialog.tsx";
import { FormField } from "../../../../components/form-field.tsx";
import { FormInput } from "../../../../components/form-input.tsx";
import { INVALID_AMOUNT, MoneyInput } from "../../../../components/money-input.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useSaved } from "../../../../components/use-saved.ts";
import {
	formatMonth,
	type IsoDate,
	isIsoDate,
	type YearMonth,
} from "../../../../core/domain/dates.ts";
import { newId } from "../../../../core/domain/id.ts";
import {
	type Cents,
	formatBRL,
	moneyInputValue,
	readMoney,
} from "../../../../core/domain/money.ts";
import type { TransferPaidView } from "../../../../core/use-cases/partner-reports.ts";
import {
	addTransferPayment,
	removeTransferPayment,
	saveTransferPayment,
} from "../../../../server/partner-reports.functions.ts";
import {
	cashFlowText,
	correctionText,
	dueText,
	openMonthText,
	undoText,
} from "./-payment-text.ts";

/** A partner's transfer of a month, as its payment needs it. */
export interface PayableTransfer extends TransferPaidView {
	partner: { id: string; name: string };
	month: YearMonth;
	totalCents: Cents;
}

type Open =
	/** `id` is chosen when the dialog opens, so a repeated save makes one payment. */
	| { kind: "pay"; transfer: PayableTransfer; id: string }
	| { kind: "undo"; transfer: PayableTransfer }
	| null;

interface Shared {
	clinic: string;
	today: IsoDate;
}

export interface TransferPaymentDialogs {
	/** Registers the payment, or changes the one there is. */
	pay: (transfer: PayableTransfer) => void;
	/** Render this once in the screen. */
	dialogs: ReactNode;
}

/**
 * State and wiring of a transfer's payment (register, change, undo): which
 * dialog is open, the toast and reloading the screen after a change.
 *
 * Example: `const payments = useTransferPaymentDialogs({ clinic, today })`.
 */
export function useTransferPaymentDialogs(shared: Shared): TransferPaymentDialogs {
	const onSaved = useSaved();
	const [open, setOpen] = useState<Open>(null);
	const common = { ...shared, onSaved, onClose: () => setOpen(null) };
	return {
		pay: (transfer) => setOpen({ kind: "pay", transfer, id: newId() }),
		dialogs:
			open === null ? null : open.kind === "pay" ? (
				<PaymentDialog
					{...common}
					transfer={open.transfer}
					newPaymentId={open.id}
					onUndo={() => setOpen({ kind: "undo", transfer: open.transfer })}
				/>
			) : (
				<UndoPayment {...common} transfer={open.transfer} />
			),
	};
}

/** "Registrar pagamento" or "Alterar pagamento"; nothing when nothing is owed. */
export function PaymentButton({
	transfer,
	onPay,
}: {
	transfer: PayableTransfer;
	onPay: (transfer: PayableTransfer) => void;
}) {
	const { payment, settlement, partner } = transfer;
	if (settlement.status === "none") return null;
	const Icon = payment ? Pencil : Check;
	return (
		<Button
			size="sm"
			variant={settlement.status === "overdue" ? "default" : "outline"}
			className="print:hidden"
			onClick={() => onPay(transfer)}
		>
			<Icon aria-hidden="true" />
			{payment ? "Alterar pagamento" : "Registrar pagamento"}
			<span className="sr-only"> de {partner.name}</span>
		</Button>
	);
}

interface DialogProps extends Shared {
	transfer: PayableTransfer;
	onClose: () => void;
	onSaved: (message: string) => Promise<void>;
}

const FIELD_IDS = { paidDate: "transfer-paid-date", amountCents: "transfer-amount" };

/** Writes in the amount as if typed, so the form knows it changed. */
function typeAmount(input: HTMLInputElement | null, cents: Cents): void {
	if (!input) return;
	const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
	setter?.set?.call(input, moneyInputValue(cents));
	input.dispatchEvent(new Event("input", { bubbles: true }));
}

function PaymentDialog({
	clinic,
	today,
	transfer,
	newPaymentId,
	onUndo,
	onClose,
	onSaved,
}: DialogProps & { newPaymentId: string; onUndo: () => void }) {
	const { partner, month, payment, settlement, totalCents } = transfer;
	const [paidDate, setPaidDate] = useState(payment?.paidDate ?? today);
	const amountRef = useRef<HTMLInputElement>(null);

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const amountCents = readMoney(String(form.get("amount") ?? ""));
		// The fields say so themselves before this runs (`FormDialog`).
		if (amountCents === null)
			return { fields: { [FIELD_IDS.amountCents]: INVALID_AMOUNT } };
		const paid = { paidDate: String(form.get("paidDate") ?? ""), amountCents };
		const result = payment
			? await saveTransferPayment({
					data: {
						clinicSlug: clinic,
						input: { id: payment.id, version: payment.version, ...paid },
					},
				})
			: await addTransferPayment({
					data: {
						clinicSlug: clinic,
						input: { id: newPaymentId, partnerId: partner.id, month, ...paid },
					},
				});
		if (!result.ok) return failureOf(result, FIELD_IDS);
		await onSaved(payment ? "Pagamento alterado." : "Pagamento registrado.");
		return "done";
	}

	const correction = correctionText(settlement, totalCents);
	const what = `${partner.name}, repasse de ${formatMonth(month)}.`;
	const notes = [
		`Total do mês: ${formatBRL(totalCents)}.`,
		isIsoDate(paidDate) ? cashFlowText(paidDate) : null,
		openMonthText(month, today),
	];
	return (
		<FormDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={payment ? "Alterar pagamento" : "Registrar pagamento"}
			description={payment ? what : `${what} ${dueText(settlement.dueDate, today)}.`}
			submitLabel={payment ? "Salvar" : "Registrar pagamento"}
			pendingLabel={payment ? "Salvando…" : "Registrando…"}
			exits={payment ? [{ label: "Desfazer pagamento…", onLeave: onUndo }] : []}
			onSubmit={submit}
		>
			{correction ? (
				<p role="note" className="rounded-lg border bg-muted/50 p-3 text-sm">
					{correction}
				</p>
			) : null}
			<FormField label="Pago em" htmlFor={FIELD_IDS.paidDate}>
				<FormInput
					id={FIELD_IDS.paidDate}
					name="paidDate"
					type="date"
					defaultValue={paidDate}
					max={today}
					required
					data-missing="Informe a data do pagamento."
					onChange={(event) => setPaidDate(event.currentTarget.value)}
				/>
			</FormField>
			<div className="flex flex-col gap-2">
				<FormField
					label="Valor pago"
					htmlFor={FIELD_IDS.amountCents}
					hint={notes.filter(Boolean).join(" ")}
				>
					<MoneyInput
						ref={amountRef}
						id={FIELD_IDS.amountCents}
						name="amount"
						defaultCents={payment?.amountCents ?? totalCents}
						required
						data-missing="Informe o valor pago."
					/>
				</FormField>
				{correction && totalCents > 0 ? (
					<Button
						type="button"
						variant="link"
						size="sm"
						className="h-auto min-h-9 self-start px-0 whitespace-normal underline max-xl:min-h-11"
						onClick={() => typeAmount(amountRef.current, totalCents)}
					>
						Usar o total de agora ({formatBRL(totalCents)})
					</Button>
				) : null}
			</div>
		</FormDialog>
	);
}

function UndoPayment({ clinic, transfer, onClose, onSaved }: DialogProps) {
	const { partner, month, payment } = transfer;
	async function undo(): Promise<SubmitOutcome> {
		if (!payment) return "done";
		const input = { id: payment.id, version: payment.version };
		const result = await removeTransferPayment({ data: { clinicSlug: clinic, input } });
		if (!result.ok) return failureOf(result);
		await onSaved("Pagamento desfeito.");
		return "done";
	}
	return (
		<ConfirmDialog
			open
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={`Desfazer o pagamento de ${partner.name}?`}
			description={payment ? undoText(payment, month, transfer.totalCents) : ""}
			confirmLabel="Desfazer pagamento"
			pendingLabel="Desfazendo…"
			onConfirm={undo}
		/>
	);
}
