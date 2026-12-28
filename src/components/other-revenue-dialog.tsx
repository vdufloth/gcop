import { type ReactNode, useState } from "react";
import {
	concernsKey,
	farDateConcern,
	mustConfirm,
} from "../core/domain/confirmation.ts";
import { newId } from "../core/domain/id.ts";
import {
	addOtherRevenue,
	saveOtherRevenue,
} from "../server/other-revenues.functions.ts";
import { ConcernWarnings, SAVE_ANYWAY } from "./concern-warnings.tsx";
import {
	FormDialog,
	type FormExit,
	failureOf,
	type SubmitOutcome,
} from "./form-dialog.tsx";
import {
	invoiceDraftConcerns,
	newInvoiceDraft,
	readInvoiceDraft,
} from "./invoice-form.ts";
import { InvoiceLine } from "./invoice-line.tsx";
import {
	KeptTerms,
	NotesField,
	type OtherRevenueOptions,
	type OtherRevenueValues,
	PayerField,
	type ReceivedMoney,
	TermsFields,
	WhatFields,
	WhenFields,
} from "./other-revenue-fields.tsx";
import {
	REVENUE_FIELD_IDS,
	readRevenueFields,
	readTerms,
} from "./other-revenue-form.ts";

/**
 * Registers other revenue (received, or still expected), or edits `revenue`
 * when it is given. What already arrived keeps its partner and commission, so
 * those fields are not shown for it.
 *
 * Mount it only while it is open, like `ReceiptDialog`.
 */
export function OtherRevenueDialog({
	clinic,
	options,
	revenue,
	exits,
	header,
	onClose,
	onSaved,
}: {
	clinic: string;
	options: OtherRevenueOptions;
	revenue?: OtherRevenueValues;
	exits?: FormExit[];
	/** Shown above the fields (the choice of where the money comes from). */
	header?: ReactNode;
	onClose: () => void;
	/** Called after the save, with the day and the payment method of money received. */
	onSaved: (message: string, received?: ReceivedMoney) => Promise<void>;
}) {
	const [newRevenueId] = useState(() => newId());
	const [amountCents, setAmountCents] = useState(revenue?.amountCents ?? null);
	const [hasInvoice, setHasInvoice] = useState(revenue?.hasInvoice ?? false);
	const [invoice, setInvoice] = useState(() => newInvoiceDraft(options.today));
	/** Just ticked: asks for the invoice. The ones it already had are apart. */
	const asksInvoice = hasInvoice && !revenue?.hasInvoice;
	/** When it arrived, or is expected. */
	const [date, setDate] = useState(
		revenue?.date ?? revenue?.expectedDate ?? options.today,
	);
	/** `concernsKey` of what the user already agreed to save. */
	const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
	const concerns = [
		...farDateConcern(date, options.today),
		...invoiceDraftConcerns(asksInvoice ? invoice : null, amountCents, options.today),
	];
	const arrived = revenue !== undefined && revenue.date !== null;

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const read = readRevenueFields(form);
		if ("problems" in read) return { fields: read.problems };
		const readT = arrived ? { terms: null } : readTerms(form);
		if ("problems" in readT) return { fields: readT.problems };
		const issued = readInvoiceDraft(asksInvoice ? invoice : null, amountCents);
		if ("fields" in issued) return issued;
		if (mustConfirm(concerns, confirmedKey)) {
			setConfirmedKey(concernsKey(concerns));
			return "stay";
		}
		const fields = { ...read.fields, hasInvoice, invoice: issued.value };
		if (revenue) {
			const { id, version } = revenue;
			// The form does not show when received money had been expected: keep it.
			const expectedDate = arrived ? revenue.expectedDate : fields.expectedDate;
			const input = { ...fields, id, version, expectedDate, terms: readT.terms };
			const result = await saveOtherRevenue({ data: { clinicSlug: clinic, input } });
			if (!result.ok) return failureOf(result, REVENUE_FIELD_IDS);
			if (arrived) await onSaved("Recebimento salvo.", { date });
			else await onSaved("Valor a receber salvo.");
			return "done";
		}
		const input = {
			...fields,
			id: newRevenueId,
			...readT.terms,
		};
		const result = await addOtherRevenue({ data: { clinicSlug: clinic, input } });
		if (!result.ok) return failureOf(result, REVENUE_FIELD_IDS);
		if (fields.date === null) await onSaved("Registrado em “A receber”.");
		else {
			const { paymentMethodId } = fields;
			await onSaved("Recebimento registrado.", { date, paymentMethodId });
		}
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={titleOf(revenue)}
			exits={exits}
			submitLabel={
				concerns.length > 0 && !mustConfirm(concerns, confirmedKey)
					? SAVE_ANYWAY
					: "Salvar"
			}
			check={() => {
				const issued = readInvoiceDraft(asksInvoice ? invoice : null, amountCents);
				// Following a wrong amount above, the invoice's own is not the problem.
				return "fields" in issued && amountCents !== null ? issued.fields : {};
			}}
			onSubmit={submit}
		>
			{header}
			<PayerField payers={options.payers} payerId={revenue?.payerId} />
			<WhatFields revenue={revenue} onAmount={setAmountCents} />
			<WhenFields revenue={revenue} options={options} date={date} onDate={setDate} />
			<label className="flex min-h-10 shrink-0 items-center gap-3 text-sm">
				<input
					type="checkbox"
					checked={hasInvoice}
					onChange={(event) => setHasInvoice(event.currentTarget.checked)}
					className="size-5 shrink-0"
				/>
				Com nota fiscal
			</label>
			{asksInvoice ? (
				<InvoiceLine
					draft={invoice}
					totalCents={amountCents}
					today={options.today}
					onChange={setInvoice}
				/>
			) : null}
			{arrived ? (
				<KeptTerms terms={revenue.terms} partners={options.partners} />
			) : (
				<TermsFields terms={revenue?.terms} partners={options.partners} />
			)}
			<NotesField notes={revenue?.notes} />
			<ConcernWarnings concerns={concerns} subject="receipt" />
		</FormDialog>
	);
}

function titleOf(revenue: OtherRevenueValues | undefined): string {
	if (!revenue) return "Registrar recebimento";
	return revenue.date === null ? "Editar valor a receber" : "Editar recebimento";
}
