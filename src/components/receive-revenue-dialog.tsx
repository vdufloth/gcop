import { useState } from "react";
import {
	concernsKey,
	mustConfirm,
	receiptConcerns,
} from "../core/domain/confirmation.ts";
import { formatDate } from "../core/domain/dates.ts";
import { newId } from "../core/domain/id.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import { toast } from "../lib/toasts.ts";
import { markOtherRevenueReceived } from "../server/other-revenues.functions.ts";
import { ConcernWarnings, SAVE_ANYWAY } from "./concern-warnings.tsx";
import { FormDialog, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";
import { INVALID_AMOUNT, MoneyInput } from "./money-input.tsx";
import {
	type OtherRevenueOptions,
	type OtherRevenueValues,
	PaymentMethodField,
	type ReceivedMoney,
} from "./other-revenue-fields.tsx";

/**
 * Marks expected money as received: the day, the amount that arrived and how.
 * With less than expected it offers to keep the difference to receive.
 */
export function ReceiveRevenueDialog({
	clinic,
	options,
	revenue,
	payerName,
	onClose,
	onSaved,
}: {
	clinic: string;
	options: OtherRevenueOptions;
	revenue: OtherRevenueValues;
	payerName: string;
	onClose: () => void;
	onSaved: (message: string, received?: ReceivedMoney) => Promise<void>;
}) {
	const [restId] = useState(() => newId());
	const [typed, setTyped] = useState<Cents | null>(revenue.amountCents);
	const [keepRest, setKeepRest] = useState(true);
	const [date, setDate] = useState(options.today);
	/** `concernsKey` of what the user already agreed to save. */
	const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
	const concerns =
		typed === null
			? []
			: receiptConcerns({
					balanceCents: revenue.amountCents,
					amountCents: typed,
					date,
					today: options.today,
				});
	const restCents = typed === null ? 0 : revenue.amountCents - typed;

	async function submit(form: FormData): Promise<SubmitOutcome> {
		if (typed === null) return { fields: { "receive-amount": INVALID_AMOUNT } };
		if (mustConfirm(concerns, confirmedKey)) {
			setConfirmedKey(concernsKey(concerns));
			return "stay";
		}
		const paymentMethodId = String(form.get("paymentMethodId") ?? "");
		const input = {
			id: revenue.id,
			version: revenue.version,
			date,
			amountCents: typed,
			paymentMethodId,
			keepRest: restCents > 0 && keepRest,
			restId,
		};
		const result = await markOtherRevenueReceived({
			data: { clinicSlug: clinic, input },
		});
		if (!result.ok)
			return failureOf(result, {
				date: "receive-date",
				amountCents: "receive-amount",
			});
		await onSaved("Recebimento registrado.", { date, paymentMethodId });
		const { restInvoicedCents } = result.value;
		if (restInvoicedCents > 0) {
			toast.warning(
				`Confira as notas: ${formatBRL(restInvoicedCents)} do que ficou a receber já têm nota, mas aparecem em “Notas a emitir”.`,
				{ duration: 15_000 },
			);
		}
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={`Recebido de ${payerName}`}
			description={
				revenue.expectedDate
					? `${formatBRL(revenue.amountCents)} previstos para ${formatDate(revenue.expectedDate)}.`
					: undefined
			}
			submitLabel={
				concerns.length > 0 && !mustConfirm(concerns, confirmedKey)
					? SAVE_ANYWAY
					: "Registrar recebimento"
			}
			pendingLabel="Registrando…"
			onSubmit={submit}
		>
			<FormField label="Recebido em" htmlFor="receive-date">
				<FormInput
					id="receive-date"
					name="date"
					type="date"
					value={date}
					onChange={(event) => setDate(event.currentTarget.value)}
					required
				/>
			</FormField>
			<FormField label="Valor recebido" htmlFor="receive-amount">
				<MoneyInput
					id="receive-amount"
					name="amount"
					defaultCents={revenue.amountCents}
					onCentsChange={setTyped}
					required
				/>
			</FormField>
			<ConcernWarnings concerns={concerns} subject="expected" />
			{restCents > 0 ? (
				<label className="flex min-h-10 shrink-0 items-start gap-3 text-sm">
					<input
						type="checkbox"
						checked={keepRest}
						onChange={(event) => setKeepRest(event.currentTarget.checked)}
						className="mt-0.5 size-5 shrink-0"
					/>
					<span>
						Manter {formatBRL(restCents)} a receber
						<span className="block text-muted-foreground">
							Desmarcado, a diferença deixa de ser cobrada.
						</span>
					</span>
				</label>
			) : null}
			<PaymentMethodField options={options} methodId={undefined} />
		</FormDialog>
	);
}
