import { useState } from "react";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import { type BasisPoints, type Cents, formatBRL } from "../core/domain/money.ts";
import { TEXT_LIMITS } from "../core/domain/text.ts";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";
import {
	INVALID_INVOICE_AMOUNT,
	INVALID_TAX_RATE,
	type InvoiceDraft,
	invoiceDraftCents,
} from "./invoice-form.ts";
import { LimitedInput } from "./limited-field.tsx";
import { MoneyInput } from "./money-input.tsx";
import { PercentInput, readPercent } from "./percent-input.tsx";
import { Button } from "./ui/button.tsx";
import { useClinicOptions } from "./use-clinic.ts";
import { useFollowKey } from "./use-follow-key.ts";

/**
 * The invoice registered together with what it is for: one line already
 * filled in ("Emitida hoje · R$ 400,00"), whose date, amount, number and tax rate
 * can be changed, or "not issued yet".
 *
 * Example: `<InvoiceLine draft={draft.invoice} totalCents={draft.amountCents}
 * today={today} onChange={(invoice) => change({ invoice })} />`.
 */
export function InvoiceLine({
	draft,
	totalCents,
	today,
	appointmentDate,
	onChange,
}: {
	draft: InvoiceDraft;
	/** The value of what it is for; the invoice follows it until typed over. */
	totalCents: Cents | null;
	today: IsoDate;
	/** The appointment's day: before it, the invoice is not in the list yet. */
	appointmentDate?: IsoDate;
	onChange: (draft: InvoiceDraft) => void;
}) {
	const [open, setOpen] = useState(false);
	const follow = useFollowKey(totalCents);
	const cents = invoiceDraftCents(draft, totalCents);
	const when =
		draft.issueDate === today
			? "Emitida hoje"
			: `Emitida em ${formatDate(draft.issueDate)}`;
	return (
		<section
			aria-label="Nota fiscal"
			className="flex shrink-0 flex-col gap-3 rounded-lg border p-3"
		>
			<label className="flex min-h-10 items-center gap-3 text-sm">
				<input
					type="checkbox"
					checked={draft.issued}
					onChange={(event) =>
						onChange({ ...draft, issued: event.currentTarget.checked })
					}
					className="size-5 shrink-0"
				/>
				Nota já emitida
			</label>
			{draft.issued ? null : (
				<p className="text-sm text-muted-foreground">
					{appointmentDate && appointmentDate > today
						? "Entra em “Notas a emitir” no dia do atendimento."
						: "Fica em “Notas a emitir” até você registrar a nota."}
				</p>
			)}
			{draft.issued && !open ? (
				<div className="flex flex-wrap items-center justify-between gap-2 text-sm">
					<span className="font-medium">
						{when} · {cents === null ? "valor total" : formatBRL(cents)}
					</span>
					<Button
						type="button"
						size="sm"
						variant="outline"
						onClick={() => {
							setOpen(true);
							// This button is gone by then: the focus goes to the first field.
							requestAnimationFrame(() =>
								document.getElementById("invoice-date")?.focus(),
							);
						}}
					>
						Mudar dados da nota
					</Button>
				</div>
			) : null}
			{draft.issued && open ? (
				<InvoiceInputs
					today={today}
					issueDate={draft.issueDate}
					amountCents={cents}
					amountKey={follow.key}
					number={draft.number}
					taxRateBps={draft.taxRateBps}
					onChange={(changes) => {
						if ("amountCents" in changes) follow.stop();
						onChange({ ...draft, ...changes });
					}}
				/>
			) : null}
		</section>
	);
}

/** Date, amount, number and tax rate of an invoice, for the line above and the dialog. */
export function InvoiceInputs({
	today,
	issueDate,
	amountCents,
	amountKey,
	number,
	taxRateBps,
	onChange,
}: {
	today: IsoDate;
	issueDate: IsoDate;
	amountCents: Cents | null;
	/** Another key starts the amount field over, with `amountCents`. */
	amountKey?: string;
	number: string;
	/** Undefined: the clinic's current rate. */
	taxRateBps: BasisPoints | null | undefined;
	onChange: (
		changes: Partial<
			Pick<InvoiceDraft, "issueDate" | "amountCents" | "number" | "taxRateBps">
		>,
	) => void;
}) {
	const clinic = useClinicOptions();
	return (
		<div className="grid gap-4 sm:grid-cols-2">
			<FormField label="Emitida em" htmlFor="invoice-date">
				<FormInput
					id="invoice-date"
					type="date"
					value={issueDate}
					max={today}
					onChange={(event) => onChange({ issueDate: event.currentTarget.value })}
					required
				/>
			</FormField>
			<FormField label="Valor da nota" htmlFor="invoice-amount">
				<MoneyInput
					key={amountKey}
					id="invoice-amount"
					defaultCents={amountCents}
					onCentsChange={(cents) => onChange({ amountCents: cents })}
					invalidText={INVALID_INVOICE_AMOUNT}
					required
				/>
			</FormField>
			<FormField label="Número (opcional)" htmlFor="invoice-number">
				<LimitedInput
					id="invoice-number"
					name="invoiceNumber"
					defaultValue={number}
					limit={TEXT_LIMITS.invoiceNumber}
					autoComplete="off"
					onChange={(event) => onChange({ number: event.currentTarget.value })}
				/>
			</FormField>
			<FormField label="Alíquota do imposto" htmlFor="invoice-tax-rate">
				<PercentInput
					id="invoice-tax-rate"
					invalidText={INVALID_TAX_RATE}
					defaultBps={
						taxRateBps === null ? undefined : (taxRateBps ?? clinic.taxRateBps)
					}
					onChange={(event) => {
						const typed = readPercent(event.currentTarget.value);
						onChange({ taxRateBps: typed !== null && typed > 10_000 ? null : typed });
					}}
					required
				/>
			</FormField>
		</div>
	);
}
