import { useState } from "react";
import { concernsKey, mustConfirm } from "../core/domain/confirmation.ts";
import type { IsoDate } from "../core/domain/dates.ts";
import { newId } from "../core/domain/id.ts";
import { type BasisPoints, type Cents, formatBRL } from "../core/domain/money.ts";
import type { InvoiceListItem, InvoiceSource } from "../core/ports/index.ts";
import { addInvoice, saveInvoice } from "../server/invoices.functions.ts";
import { ConcernWarnings, SAVE_ANYWAY } from "./concern-warnings.tsx";
import { FormDialog, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import {
	INVALID_INVOICE_AMOUNT,
	INVALID_TAX_RATE,
	INVOICE_FIELD_IDS,
	invoiceProblems,
	issueConcerns,
} from "./invoice-form.ts";
import { InvoiceInputs } from "./invoice-line.tsx";

/** What a new invoice is for, and how much is still to be invoiced of it. */
export interface InvoiceTarget {
	source: InvoiceSource;
	who: string;
	missingCents: Cents;
}

/**
 * Registers an invoice of `target`, filled in with today and what is missing,
 * or edits `invoice`. Mount it only while it is open.
 */
export function InvoiceDialog({
	clinic,
	today,
	target,
	invoice,
	onClose,
	onSaved,
}: {
	clinic: string;
	today: IsoDate;
	target?: InvoiceTarget;
	invoice?: InvoiceListItem;
	onClose: () => void;
	onSaved: (message: string, issueDate: IsoDate) => Promise<void>;
}) {
	const [newInvoiceId] = useState(() => newId());
	const [fields, setFields] = useState(() => ({
		issueDate: invoice?.issueDate ?? today,
		// An invoice above the value is allowed, but there is nothing to suggest then.
		amountCents: (invoice?.amountCents ?? (target?.missingCents || null)) as
			| Cents
			| null
			| undefined,
		number: invoice?.number ?? "",
		taxRateBps: invoice?.taxRateBps as BasisPoints | null | undefined,
	}));
	const missing = target?.missingCents ?? null;
	const excess =
		missing !== null && fields.amountCents ? fields.amountCents - missing : 0;

	/** `concernsKey` of what the user already agreed to save. */
	const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
	// The amount above what is missing has its own line below: only the date asks.
	const concerns = issueConcerns({
		issueDate: fields.issueDate,
		amountCents: fields.amountCents ?? 0,
		today,
	});

	async function submit(): Promise<SubmitOutcome> {
		const { issueDate, number, taxRateBps } = fields;
		const amountCents = fields.amountCents ?? null;
		if (amountCents === null)
			return { fields: { "invoice-amount": INVALID_INVOICE_AMOUNT } };
		if (taxRateBps === null)
			return { fields: { "invoice-tax-rate": INVALID_TAX_RATE } };
		if (mustConfirm(concerns, confirmedKey)) {
			setConfirmedKey(concernsKey(concerns));
			return "stay";
		}
		const values = { issueDate, amountCents, number, taxRateBps };
		if (invoice) {
			const { id, version } = invoice;
			const result = await saveInvoice({
				data: { clinicSlug: clinic, input: { ...values, id, version } },
			});
			if (!result.ok) return failureOf(result, INVOICE_FIELD_IDS);
			await onSaved("Nota fiscal salva.", issueDate);
			return "done";
		}
		if (!target) return "done";
		const result = await addInvoice({
			data: {
				clinicSlug: clinic,
				input: { ...values, id: newInvoiceId, source: target.source },
			},
		});
		if (!result.ok) return failureOf(result, INVOICE_FIELD_IDS);
		await onSaved("Nota fiscal registrada.", issueDate);
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={invoice ? "Editar nota fiscal" : "Registrar nota fiscal"}
			description={invoice?.who ?? target?.who}
			submitLabel={
				concerns.length > 0 && !mustConfirm(concerns, confirmedKey)
					? SAVE_ANYWAY
					: "Salvar"
			}
			check={() => invoiceProblems(fields)}
			onSubmit={submit}
		>
			<InvoiceInputs
				today={today}
				issueDate={fields.issueDate}
				amountCents={fields.amountCents ?? null}
				number={fields.number}
				taxRateBps={fields.taxRateBps}
				onChange={(changes) => setFields((current) => ({ ...current, ...changes }))}
			/>
			<ConcernWarnings concerns={concerns} subject="receipt" />
			{excess > 0 ? (
				<p role="status" className="text-sm text-muted-foreground">
					{missing === 0
						? "As notas já registradas cobrem o valor todo."
						: `A nota passa em ${formatBRL(excess)} do que falta emitir.`}
				</p>
			) : null}
		</FormDialog>
	);
}
