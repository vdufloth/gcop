import { useState } from "react";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import { overpaymentCents } from "../core/domain/entry.ts";
import { type Cents, formatBRL } from "../core/domain/money.ts";
import { findOpenEntries } from "../server/entries.functions.ts";
import { addReceipt, saveReceipt } from "../server/receipts.functions.ts";
import { type EntryRow, entryWhat, entryWho } from "./entry-list.tsx";
import { FormDialog, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { MoneyInput, readMoney } from "./money-input.tsx";
import { OptionSelect, type SelectOption } from "./option-select.tsx";
import { SearchPicker } from "./search-picker.tsx";
import { Input } from "./ui/input.tsx";
import { Textarea } from "./ui/textarea.tsx";

/** The entry a receipt goes to, as the dialog needs it. */
export interface ReceiptTarget {
	id: string;
	/** Patient or payer. */
	who: string;
	date: IsoDate;
	/** Balance still to receive, not counting the receipt being edited. */
	balanceCents: Cents;
}

/** The receipt being edited. */
export interface ReceiptFormValues {
	id: string;
	date: IsoDate;
	amountCents: Cents;
	paymentMethodId: string | null;
	paymentMethodName: string | null;
	notes: string | null;
}

export interface ReceiptOptions {
	today: IsoDate;
	paymentMethods: { id: string; name: string }[];
}

/** The balance of a listed entry, as a target for a new receipt. */
export function receiptTargetOf(entry: EntryRow): ReceiptTarget {
	return {
		id: entry.id,
		who: entryWho(entry),
		date: entry.date,
		balanceCents: entry.settlement.openCents,
	};
}

/** Active payment methods, plus the receipt's own when it is inactive by now. */
function paymentMethodOptions(
	options: ReceiptOptions,
	receipt: ReceiptFormValues | undefined,
): SelectOption[] {
	const items = options.paymentMethods.map(({ id, name }) => ({
		value: id,
		label: name,
	}));
	const linked = receipt?.paymentMethodId;
	if (!linked || items.some((item) => item.value === linked)) return items;
	return [...items, { value: linked, label: receipt.paymentMethodName ?? "Inativa" }];
}

/**
 * Registers a receipt, or edits `receipt` when it is given. Without `entry`
 * it starts by picking one of the entries that still have a balance (any
 * month, searched by patient or payer). An amount above the balance is
 * allowed, after a warning that has to be confirmed.
 *
 * Mount it only while it is open, so each opening starts clean:
 * `{adding ? <ReceiptDialog clinic={clinic} options={options} onClose={close}
 * onSaved={reload} /> : null}`.
 */
export function ReceiptDialog({
	clinic,
	options,
	entry,
	receipt,
	onClose,
	onSaved,
}: {
	clinic: string;
	options: ReceiptOptions;
	entry?: ReceiptTarget;
	receipt?: ReceiptFormValues;
	onClose: () => void;
	onSaved: () => void | Promise<void>;
}) {
	const [target, setTarget] = useState<ReceiptTarget | null>(entry ?? null);
	const suggestedCents = receipt?.amountCents ?? positiveOrNull(target?.balanceCents);
	const [typedCents, setTypedCents] = useState<Cents | null | undefined>(undefined);
	/** The amount the user already agreed to save above the balance. */
	const [confirmedCents, setConfirmedCents] = useState<Cents | null>(null);
	const amountCents = typedCents === undefined ? suggestedCents : typedCents;
	const excessCents =
		target && amountCents !== null
			? overpaymentCents(target.balanceCents, amountCents)
			: 0;

	function pick(next: ReceiptTarget | null) {
		setTarget(next);
		setTypedCents(undefined);
		setConfirmedCents(null);
	}

	async function submit(form: FormData): Promise<SubmitOutcome> {
		if (!target) return { error: "Escolha o lançamento." };
		const cents = readMoney(form.get("amount"));
		if (cents === null) return { error: "Valor inválido. Use um número como 150,00." };
		if (overpaymentCents(target.balanceCents, cents) > 0 && confirmedCents !== cents) {
			setTypedCents(cents);
			setConfirmedCents(cents);
			return "stay";
		}
		const fields = {
			date: String(form.get("date") ?? ""),
			amountCents: cents,
			paymentMethodId: String(form.get("paymentMethodId") ?? ""),
			notes: String(form.get("notes") ?? ""),
		};
		const result = receipt
			? await saveReceipt({
					data: { clinicSlug: clinic, input: { id: receipt.id, ...fields } },
				})
			: await addReceipt({
					data: { clinicSlug: clinic, input: { entryId: target.id, ...fields } },
				});
		if (!result.ok) return { error: result.message };
		await onSaved();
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
				excessCents > 0 && confirmedCents === amountCents
					? "Salvar mesmo assim"
					: "Salvar"
			}
			onSubmit={submit}
		>
			{entry ? (
				<TargetSummary target={entry} />
			) : (
				<FormField label="Lançamento" htmlFor="receipt-entry">
					<OpenEntryPicker clinic={clinic} selected={target} onSelect={pick} />
				</FormField>
			)}
			<FormField label="Valor" htmlFor="receipt-amount">
				<MoneyInput
					// A newly picked entry brings its own suggested amount.
					key={target?.id ?? "none"}
					id="receipt-amount"
					name="amount"
					defaultCents={suggestedCents}
					onCentsChange={setTypedCents}
					required
				/>
			</FormField>
			{target && excessCents > 0 ? (
				<OverpaymentWarning
					balanceCents={target.balanceCents}
					excessCents={excessCents}
				/>
			) : null}
			<FormField label="Data" htmlFor="receipt-date">
				<Input
					id="receipt-date"
					name="date"
					type="date"
					defaultValue={receipt?.date ?? options.today}
					required
				/>
			</FormField>
			<FormField label="Forma de pagamento" htmlFor="receipt-payment-method">
				<OptionSelect
					id="receipt-payment-method"
					name="paymentMethodId"
					defaultValue={receipt?.paymentMethodId ?? ""}
					emptyLabel="Não informada"
					options={paymentMethodOptions(options, receipt)}
				/>
			</FormField>
			<FormField label="Observações" htmlFor="receipt-notes">
				<Textarea
					id="receipt-notes"
					name="notes"
					defaultValue={receipt?.notes ?? ""}
					maxLength={2000}
					rows={2}
				/>
			</FormField>
		</FormDialog>
	);
}

function positiveOrNull(cents: Cents | undefined): Cents | null {
	return cents !== undefined && cents > 0 ? cents : null;
}

function TargetSummary({ target }: { target: ReceiptTarget }) {
	return (
		<p className="rounded-md border px-3 py-2 text-sm">
			<span className="font-medium">{target.who}</span>
			<span className="text-muted-foreground">
				{" · "}
				{formatDate(target.date)}
				{" · saldo "}
				{formatBRL(target.balanceCents)}
			</span>
		</p>
	);
}

function OverpaymentWarning({
	balanceCents,
	excessCents,
}: {
	balanceCents: Cents;
	excessCents: Cents;
}) {
	return (
		<div role="alert" className="rounded-md border border-amber-500/50 p-3 text-sm">
			<p className="font-medium">
				O valor passa do saldo do lançamento ({formatBRL(Math.max(0, balanceCents))}).
			</p>
			<p className="mt-1 text-muted-foreground">
				Serão {formatBRL(excessCents)} recebidos a mais. Se for isso mesmo, confirme em
				“Salvar mesmo assim”.
			</p>
		</div>
	);
}

interface OpenEntry extends EntryRow {
	target: ReceiptTarget;
}

function OpenEntryPicker({
	clinic,
	selected,
	onSelect,
}: {
	clinic: string;
	selected: ReceiptTarget | null;
	onSelect: (target: ReceiptTarget | null) => void;
}) {
	const [picked, setPicked] = useState<OpenEntry | null>(null);

	async function search(query: string): Promise<OpenEntry[]> {
		const found = await findOpenEntries({
			data: { clinicSlug: clinic, input: { query, limit: 8 } },
		});
		return found.entries.map((entry) => ({ ...entry, target: receiptTargetOf(entry) }));
	}

	return (
		<SearchPicker
			id="receipt-entry"
			placeholder="Buscar por paciente ou pagador"
			selected={selected ? picked : null}
			onSelect={(entry) => {
				setPicked(entry);
				onSelect(entry?.target ?? null);
			}}
			search={search}
			itemKey={(entry) => entry.id}
			renderItem={(entry) => <OpenEntryLine entry={entry} />}
			emptyText="Nenhum lançamento em aberto encontrado."
		/>
	);
}

function OpenEntryLine({ entry }: { entry: OpenEntry }) {
	const details = [formatDate(entry.date), entryWhat(entry)]
		.filter(Boolean)
		.join(" · ");
	return (
		<span className="flex flex-col">
			<span className="font-medium">{entry.target.who}</span>
			<span className="text-muted-foreground">
				{details} · saldo {formatBRL(entry.target.balanceCents)}
			</span>
		</span>
	);
}
