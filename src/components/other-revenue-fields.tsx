import { useEffect, useRef, useState } from "react";
import type { ReceiptTerms } from "../core/domain/appointment.ts";
import type { IsoDate } from "../core/domain/dates.ts";
import { type BasisPoints, type Cents, formatPercent } from "../core/domain/money.ts";
import { TEXT_LIMITS } from "../core/domain/text.ts";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";
import { LimitedInput, LimitedTextarea } from "./limited-field.tsx";
import { MoneyInput } from "./money-input.tsx";
import { OptionSelect, type SelectOption } from "./option-select.tsx";
import { PercentInput } from "./percent-input.tsx";

/* The fields of the "outra receita" form (`other-revenue-dialog.tsx`). */

/** Other revenue as its form needs it. */
export interface OtherRevenueValues {
	id: string;
	version: number;
	payerId: string;
	description: string | null;
	date: IsoDate | null;
	expectedDate: IsoDate | null;
	amountCents: Cents;
	paymentMethodId: string | null;
	hasInvoice: boolean;
	notes: string | null;
	terms: ReceiptTerms;
}

interface Named {
	id: string;
	name: string;
	active: boolean;
}

export interface OtherRevenueOptions {
	today: IsoDate;
	payers: Named[];
	partners: (Named & { commissionRateBps: BasisPoints })[];
	paymentMethods: Named[];
	/** The payment method a new one starts with (the last one used here). */
	lastPaymentMethodId?: string;
}

export const INVALID_COMMISSION =
	"Comissão inválida. Use um número de 0 a 100, como 40 ou 37,5.";

/** Money that arrived, as its form was saved. */
export interface ReceivedMoney {
	date: string;
	/** Only of what was registered now: the next form starts with it. */
	paymentMethodId?: string;
}

/** The value of "Novo pagador…" in the payer field. */
export const NEW_PAYER = "new";
const NEW_PAYER_ID = "revenue-new-payer";

function offered(items: Named[], linkedId: string | null | undefined): SelectOption[] {
	return items
		.filter((item) => item.active || item.id === linkedId)
		.map(({ id, name }) => ({ value: id, label: name }));
}

/** Who pays: one of the registered payers, or a new one named right here. */
export function PayerField({
	payers,
	payerId,
}: {
	payers: Named[];
	payerId: string | undefined;
}) {
	const known = offered(payers, payerId);
	const first = payerId ?? (known.length === 0 ? NEW_PAYER : "");
	const [chosen, setChosen] = useState(first);
	/** The person chose it: opening on "Novo pagador…" leaves the focus alone. */
	const picked = useRef(false);

	useEffect(() => {
		if (!picked.current || chosen !== NEW_PAYER) return;
		document.getElementById(NEW_PAYER_ID)?.focus();
	}, [chosen]);

	return (
		<>
			<FormField label="Pagador" htmlFor="revenue-payer">
				<OptionSelect
					id="revenue-payer"
					name="payerId"
					value={chosen}
					emptyLabel="Escolha o pagador"
					options={[...known, { value: NEW_PAYER, label: "Novo pagador…" }]}
					onChange={(event) => {
						picked.current = true;
						setChosen(event.currentTarget.value);
					}}
					required
					data-missing="Escolha o pagador."
				/>
			</FormField>
			{chosen === NEW_PAYER ? (
				<FormField label="Nome do pagador" htmlFor={NEW_PAYER_ID}>
					<LimitedInput
						id={NEW_PAYER_ID}
						name="newPayerName"
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						required
						data-missing="Informe o nome do pagador."
					/>
				</FormField>
			) : null}
		</>
	);
}

/** Description and amount. */
export function WhatFields({
	revenue,
	onAmount,
}: {
	revenue: OtherRevenueValues | undefined;
	/** Follows the amount as it is typed. */
	onAmount: (cents: Cents | null) => void;
}) {
	return (
		<>
			<FormField label="Descrição" htmlFor="revenue-description">
				<LimitedInput
					id="revenue-description"
					name="description"
					defaultValue={revenue?.description ?? ""}
					limit={TEXT_LIMITS.text}
					autoComplete="off"
				/>
			</FormField>
			<FormField label="Valor" htmlFor="revenue-amount">
				<MoneyInput
					id="revenue-amount"
					name="amount"
					defaultCents={revenue?.amountCents ?? null}
					onCentsChange={onAmount}
					required
				/>
			</FormField>
		</>
	);
}

export function PaymentMethodField({
	options,
	methodId,
}: {
	options: Pick<OtherRevenueOptions, "paymentMethods" | "lastPaymentMethodId">;
	/** The one already recorded; undefined for money being received now. */
	methodId: string | null | undefined;
}) {
	const methods = offered(options.paymentMethods, methodId);
	const last = options.lastPaymentMethodId ?? "";
	const start = methods.some((method) => method.value === last) ? last : "";
	return (
		<FormField label="Forma de pagamento" htmlFor="revenue-method">
			<OptionSelect
				id="revenue-method"
				name="paymentMethodId"
				defaultValue={methodId === undefined ? start : (methodId ?? "")}
				emptyLabel="Não informada"
				options={methods}
			/>
		</FormField>
	);
}

/**
 * When it arrived and how, or when it is expected. A new one chooses between
 * the two; an existing one keeps being what it is ("Recebi" and "Voltar
 * para A receber…" change that).
 */
export function WhenFields({
	revenue,
	options,
	date,
	onDate,
}: {
	revenue: OtherRevenueValues | undefined;
	options: OtherRevenueOptions;
	/** When it arrived, or is expected. */
	date: IsoDate;
	onDate: (date: IsoDate) => void;
}) {
	const [received, setReceived] = useState(revenue ? revenue.date !== null : true);
	return (
		<>
			{revenue ? null : (
				<label className="flex min-h-10 shrink-0 items-center gap-3 text-sm">
					<input
						type="checkbox"
						checked={received}
						onChange={(event) => setReceived(event.currentTarget.checked)}
						className="size-5 shrink-0"
					/>
					Já recebido
				</label>
			)}
			{received ? (
				<>
					<FormField label="Recebido em" htmlFor="revenue-date">
						<FormInput
							id="revenue-date"
							name="date"
							type="date"
							value={date}
							onChange={(event) => onDate(event.currentTarget.value)}
							required
						/>
					</FormField>
					<PaymentMethodField
						options={options}
						methodId={revenue ? revenue.paymentMethodId : undefined}
					/>
				</>
			) : (
				<FormField
					label="Previsto para"
					htmlFor="revenue-expected"
					hint="Fica em “A receber” até você marcar como recebido."
				>
					<FormInput
						id="revenue-expected"
						name="expectedDate"
						type="date"
						value={date}
						onChange={(event) => onDate(event.currentTarget.value)}
						required
					/>
				</FormField>
			)}
		</>
	);
}

/** Partner and commission: only while the money has not arrived. */
export function TermsFields({
	terms,
	partners,
}: {
	terms: ReceiptTerms | undefined;
	partners: OtherRevenueOptions["partners"];
}) {
	const [partnerId, setPartnerId] = useState(terms?.partnerId ?? "");
	const partner = partners.find((item) => item.id === partnerId);
	const rateBps =
		terms && terms.partnerId === partnerId
			? terms.commissionRateBps
			: partner?.commissionRateBps;
	return (
		<>
			<FormField label="Parceiro" htmlFor="revenue-partner">
				<OptionSelect
					id="revenue-partner"
					name="partnerId"
					value={partnerId}
					emptyLabel="Sem parceiro"
					options={offered(partners, terms?.partnerId)}
					onChange={(event) => setPartnerId(event.currentTarget.value)}
				/>
			</FormField>
			{partner ? (
				<FormField label="Comissão" htmlFor="revenue-commission">
					<PercentInput
						// Another partner brings another rate: start the field over.
						key={partnerId}
						id="revenue-commission"
						name="commission"
						invalidText={INVALID_COMMISSION}
						defaultBps={rateBps}
						required
					/>
				</FormField>
			) : null}
		</>
	);
}

/** The partner and commission of money that already arrived, and how to change them. */
export function KeptTerms({
	terms,
	partners,
}: {
	terms: ReceiptTerms;
	partners: OtherRevenueOptions["partners"];
}) {
	const partner = partners.find((item) => item.id === terms.partnerId);
	const kept = partner
		? `${partner.name}, comissão de ${formatPercent(terms.commissionRateBps)}`
		: "Sem parceiro";
	return (
		<p className="text-sm break-words text-muted-foreground">
			{kept}. Para mudar o parceiro ou a comissão, volte para “A receber” antes.
		</p>
	);
}

export function NotesField({ notes }: { notes: string | null | undefined }) {
	return (
		<FormField label="Observações" htmlFor="revenue-notes">
			<LimitedTextarea
				id="revenue-notes"
				name="notes"
				defaultValue={notes ?? ""}
				limit={TEXT_LIMITS.text}
				rows={2}
			/>
		</FormField>
	);
}
