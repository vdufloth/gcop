import { type ReactNode, useState } from "react";
import {
	concernsKey,
	mustConfirm,
	receiptConcerns,
} from "../core/domain/confirmation.ts";
import type { IsoDate } from "../core/domain/dates.ts";
import { newId } from "../core/domain/id.ts";
import type { Cents } from "../core/domain/money.ts";
import { TEXT_LIMITS } from "../core/domain/text.ts";
import { addReceipt, saveReceipt } from "../server/receipts.functions.ts";
import { ConcernWarnings, SAVE_ANYWAY } from "./concern-warnings.tsx";
import { FormDialog, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";
import { LimitedTextarea } from "./limited-field.tsx";
import { INVALID_AMOUNT, MoneyInput } from "./money-input.tsx";
import { OptionSelect, type SelectOption } from "./option-select.tsx";
import {
	OpenAppointmentPicker,
	type ReceiptTarget,
	TargetSummary,
} from "./receipt-target.tsx";

/** The receipt being edited. */
export interface ReceiptFormValues {
	id: string;
	/** The version the screen loaded; the edit is refused if it moved on. */
	version: number;
	date: IsoDate;
	amountCents: Cents;
	paymentMethodId: string | null;
	paymentMethodName: string | null;
	notes: string | null;
}

export interface ReceiptOptions {
	today: IsoDate;
	paymentMethods: { id: string; name: string; active: boolean }[];
	/** The payment method a new receipt starts with (the last one used here). */
	lastPaymentMethodId?: string;
}

/** Where each thing the server may refuse is typed. */
const FIELD_IDS = {
	appointmentId: "receipt-appointment",
	date: "receipt-date",
	amountCents: "receipt-amount",
	paymentMethodId: "receipt-payment-method",
	notes: "receipt-notes",
};

/** Active payment methods, plus the receipt's own when it is inactive by now. */
function paymentMethodOptions(
	options: ReceiptOptions,
	receipt: ReceiptFormValues | undefined,
): SelectOption[] {
	const linked = receipt?.paymentMethodId;
	return options.paymentMethods
		.filter((method) => method.active || method.id === linked)
		.map(({ id, name }) => ({ value: id, label: name }));
}

/** The payment method the field starts on: the receipt's, or the last one used if still offered. */
function startingMethod(
	options: ReceiptOptions,
	receipt: ReceiptFormValues | undefined,
	offered: SelectOption[],
): string {
	if (receipt) return receipt.paymentMethodId ?? "";
	const last = options.lastPaymentMethodId ?? "";
	return offered.some((option) => option.value === last) ? last : "";
}

function positiveOrNull(cents: Cents | undefined): Cents | null {
	return cents !== undefined && cents > 0 ? cents : null;
}

interface ReceiptDialogProps {
	clinic: string;
	options: ReceiptOptions;
	appointment?: ReceiptTarget;
	receipt?: ReceiptFormValues;
	/** Shown above the fields (the choice of where the money comes from). */
	header?: ReactNode;
	onClose: () => void;
	/** Called after the save, with the day and the payment method that were chosen. */
	onSaved: (saved: { date: string; paymentMethodId: string }) => void | Promise<void>;
}

/**
 * Registers a receipt, or edits `receipt` when it is given. Without `appointment`
 * it starts by picking one of the appointments that still have a balance. An
 * amount above the balance, or a date far from today, is allowed after a
 * warning that has to be confirmed (`core/domain/confirmation.ts`). A new
 * receipt carries an id made when the dialog opens, so a repeated save gives
 * one receipt.
 *
 * Mount it only while it is open, so each opening starts clean:
 * `{adding ? <ReceiptDialog clinic={clinic} options={options} onClose={close}
 * onSaved={reload} /> : null}`.
 */
export function ReceiptDialog({
	clinic,
	options,
	appointment,
	receipt,
	header,
	onClose,
	onSaved,
}: ReceiptDialogProps) {
	const [newReceiptId] = useState(() => newId());
	const [target, setTarget] = useState<ReceiptTarget | null>(appointment ?? null);
	const suggestedCents = receipt?.amountCents ?? positiveOrNull(target?.balanceCents);
	const [typedCents, setTypedCents] = useState<Cents | null | undefined>(undefined);
	const [date, setDate] = useState(receipt?.date ?? options.today);
	/** `concernsKey` of what the user already agreed to save. */
	const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
	const amountCents = typedCents === undefined ? suggestedCents : typedCents;
	const concerns =
		target && amountCents !== null
			? receiptConcerns({
					balanceCents: target.balanceCents,
					amountCents,
					date,
					today: options.today,
				})
			: [];
	const offered = paymentMethodOptions(options, receipt);

	function pick(next: ReceiptTarget | null) {
		setTarget(next);
		setTypedCents(undefined);
		setConfirmedKey(null);
	}

	async function save(
		appointmentId: string,
		fields: {
			date: string;
			amountCents: Cents;
			paymentMethodId: string;
			notes: string;
		},
	) {
		if (receipt) {
			const { id, version } = receipt;
			return saveReceipt({
				data: { clinicSlug: clinic, input: { id, version, ...fields } },
			});
		}
		return addReceipt({
			data: {
				clinicSlug: clinic,
				input: { id: newReceiptId, appointmentId, ...fields },
			},
		});
	}

	async function submit(form: FormData): Promise<SubmitOutcome> {
		// The fields say so themselves before this runs (`FormDialog`).
		if (!target) return { error: "Escolha o atendimento." };
		if (amountCents === null) return { fields: { "receipt-amount": INVALID_AMOUNT } };
		if (mustConfirm(concerns, confirmedKey)) {
			setConfirmedKey(concernsKey(concerns));
			return "stay";
		}
		const paymentMethodId = String(form.get("paymentMethodId") ?? "");
		const notes = String(form.get("notes") ?? "");
		const result = await save(target.id, { date, amountCents, paymentMethodId, notes });
		if (!result.ok) return failureOf(result, FIELD_IDS);
		await onSaved({ date, paymentMethodId });
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={receipt ? "Editar recebimento" : "Registrar recebimento"}
			submitLabel={
				concerns.length > 0 && !mustConfirm(concerns, confirmedKey)
					? SAVE_ANYWAY
					: "Salvar"
			}
			onSubmit={submit}
		>
			{header}
			{appointment ? (
				<TargetSummary target={appointment} />
			) : (
				<FormField label="Atendimento" htmlFor="receipt-appointment" errorInside>
					<OpenAppointmentPicker clinic={clinic} selected={target} onSelect={pick} />
				</FormField>
			)}
			<FormField label="Valor" htmlFor="receipt-amount">
				<MoneyInput
					// A newly picked appointment brings its own suggested amount.
					key={target?.id ?? "none"}
					id="receipt-amount"
					name="amount"
					defaultCents={suggestedCents}
					onCentsChange={setTypedCents}
					required
				/>
			</FormField>
			<FormField label="Data" htmlFor="receipt-date">
				<FormInput
					id="receipt-date"
					name="date"
					type="date"
					value={date}
					onChange={(event) => setDate(event.currentTarget.value)}
					required
				/>
			</FormField>
			<ConcernWarnings concerns={concerns} subject="receipt" />
			<FormField label="Forma de pagamento" htmlFor="receipt-payment-method">
				<OptionSelect
					id="receipt-payment-method"
					name="paymentMethodId"
					defaultValue={startingMethod(options, receipt, offered)}
					emptyLabel="Não informada"
					options={offered}
				/>
			</FormField>
			<FormField label="Observações" htmlFor="receipt-notes">
				<LimitedTextarea
					id="receipt-notes"
					name="notes"
					defaultValue={receipt?.notes ?? ""}
					limit={TEXT_LIMITS.text}
					rows={2}
				/>
			</FormField>
		</FormDialog>
	);
}
