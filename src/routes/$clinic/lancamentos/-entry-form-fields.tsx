import { Link } from "@tanstack/react-router";
import { ForecastSummary } from "../../../components/forecast-summary.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedInput } from "../../../components/limited-field.tsx";
import { MoneyInput } from "../../../components/money-input.tsx";
import { OptionSelect, type SelectOption } from "../../../components/option-select.tsx";
import {
	PatientPicker,
	type PickedPatient,
} from "../../../components/patient-picker.tsx";
import { PercentInput } from "../../../components/percent-input.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { Label } from "../../../components/ui/label.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { hoursInputValue } from "../../../core/domain/duration.ts";
import { formatPercent } from "../../../core/domain/money.ts";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import type { EntryView } from "../../../core/use-cases/entries.ts";
import {
	type EntryDraft,
	materialWithoutPartner,
	type PreviewTerms,
} from "./-entry-draft.ts";

/** The groups of fields of the entry form (`-entry-form.tsx`). */

type Change = (changes: Partial<EntryDraft>) => void;

export function AppointmentFields({
	clinic,
	patient,
	onPatient,
	procedures,
	procedureId,
}: {
	clinic: string;
	patient: PickedPatient | null;
	onPatient: (patient: PickedPatient | null) => void;
	procedures: SelectOption[];
	procedureId: string;
}) {
	return (
		<>
			<FormField label="Paciente" htmlFor="entry-patient">
				<PatientPicker
					clinic={clinic}
					id="entry-patient"
					selected={patient}
					onSelect={onPatient}
				/>
			</FormField>
			<FormField label="Procedimento" htmlFor="entry-procedure">
				<OptionSelect
					id="entry-procedure"
					name="procedureId"
					defaultValue={procedureId}
					emptyLabel="Não informado"
					options={procedures}
				/>
			</FormField>
		</>
	);
}

export function ContractFields({
	payers,
	payerId,
	description,
	durationMinutes,
}: {
	payers: SelectOption[];
	payerId: string;
	description: string;
	durationMinutes: number | null;
}) {
	return (
		<>
			<FormField
				label="Pagador"
				htmlFor="entry-payer"
				hint="Pagadores são cadastrados em Contratos."
			>
				<OptionSelect
					id="entry-payer"
					name="payerId"
					defaultValue={payerId}
					emptyLabel="Escolha o pagador"
					options={payers}
					required
				/>
			</FormField>
			<div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
				<FormField label="Descrição" htmlFor="entry-description">
					<LimitedInput
						id="entry-description"
						name="description"
						defaultValue={description}
						limit={TEXT_LIMITS.text}
						autoComplete="off"
					/>
				</FormField>
				<FormField label="Horas" htmlFor="entry-hours" hint="Ex.: 20, 1,5 ou 1:30">
					<Input
						id="entry-hours"
						name="hours"
						type="text"
						inputMode="text"
						defaultValue={
							durationMinutes === null ? "" : hoursInputValue(durationMinutes)
						}
						autoComplete="off"
					/>
				</FormField>
			</div>
		</>
	);
}

function commissionHint(hasPartner: boolean): string {
	if (!hasPartner) return "Sem parceiro não há comissão.";
	return "Percentual deste lançamento. Vazio = padrão do parceiro.";
}

function CommissionField({
	draft,
	change,
	hasPartner,
	terms,
}: {
	draft: EntryDraft;
	change: Change;
	hasPartner: boolean;
	terms: PreviewTerms;
}) {
	const placeholder =
		terms.partnerRateBps === null
			? undefined
			: `Padrão do parceiro (${formatPercent(terms.partnerRateBps)})`;
	return (
		<FormField
			label="Comissão"
			htmlFor="entry-commission"
			hint={commissionHint(hasPartner)}
		>
			<PercentInput
				// Another partner brings another rate: start the field over.
				key={draft.partnerId}
				id="entry-commission"
				defaultBps={hasPartner ? terms.untouchedRateBps : undefined}
				placeholder={placeholder}
				disabled={!hasPartner}
				aria-invalid={terms.commissionError !== null}
				aria-describedby={terms.commissionError ? "entry-commission-error" : undefined}
				onChange={(event) => change({ commissionText: event.currentTarget.value })}
			/>
			{terms.commissionError ? (
				<p
					id="entry-commission-error"
					role="alert"
					className="text-sm text-destructive"
				>
					{terms.commissionError}
				</p>
			) : null}
		</FormField>
	);
}

/** Amount, material, partner, commission, invoice and the live preview. */
export function MoneyTermsFields({
	entry,
	draft,
	change,
	partners,
	hasPartner,
	terms,
}: {
	entry: EntryView | undefined;
	draft: EntryDraft;
	change: Change;
	partners: SelectOption[];
	hasPartner: boolean;
	terms: PreviewTerms;
}) {
	return (
		<>
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Valor" htmlFor="entry-amount">
					<MoneyInput
						id="entry-amount"
						name="amount"
						defaultCents={entry?.amountCents}
						onCentsChange={(amountCents) => change({ amountCents })}
						required
					/>
				</FormField>
				<FormField
					label="Material a repassar"
					htmlFor="entry-material"
					hint="Material adiantado pelo parceiro."
				>
					<MoneyInput
						id="entry-material"
						name="material"
						defaultCents={entry?.materialCents || undefined}
						onCentsChange={(materialCents) => change({ materialCents })}
					/>
				</FormField>
			</div>
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Parceiro" htmlFor="entry-partner">
					<OptionSelect
						id="entry-partner"
						value={draft.partnerId}
						emptyLabel="Sem parceiro"
						options={partners}
						onChange={(event) =>
							change({ partnerId: event.currentTarget.value, commissionText: null })
						}
					/>
				</FormField>
				<CommissionField
					draft={draft}
					change={change}
					hasPartner={hasPartner}
					terms={terms}
				/>
			</div>
			{materialWithoutPartner(draft) ? (
				<p role="status" className="rounded-md border border-amber-500/60 p-3 text-sm">
					Material sem parceiro: o valor sai do lucro, mas não entra no relatório de
					nenhum parceiro (aparece como “Sem parceiro” no repasse do mês). Se o material
					é de um parceiro, escolha-o acima.
				</p>
			) : null}
			<div className="flex items-center gap-3">
				<Switch
					id="entry-invoice"
					checked={draft.hasInvoice}
					onCheckedChange={(hasInvoice) => change({ hasInvoice })}
				/>
				<Label htmlFor="entry-invoice">Com nota fiscal</Label>
			</div>
			<section aria-label="Prévia" className="flex flex-col gap-2">
				<h2 className="text-sm font-medium">Prévia</h2>
				<ForecastSummary
					announce
					forecast={terms.preview}
					hasInvoice={draft.hasInvoice}
					taxRateBps={terms.taxRateBps}
					commissionRateBps={terms.commissionRateBps}
				/>
			</section>
		</>
	);
}

/**
 * "Recebido agora" of a new entry: a switch that reveals the payment method
 * and the amount (the entry's own until something else is typed). The receipt
 * is dated as the entry and saved together with it.
 */
export function ReceivedNowFields({
	draft,
	change,
	paymentMethods,
}: {
	draft: EntryDraft;
	change: Change;
	paymentMethods: SelectOption[];
}) {
	return (
		<section
			aria-label="Recebido agora"
			className="flex flex-col gap-4 rounded-lg border p-4"
		>
			<div className="flex items-center gap-3">
				<Switch
					id="entry-received-now"
					checked={draft.receivedNow}
					onCheckedChange={(receivedNow) =>
						change({ receivedNow, receivedCents: undefined })
					}
				/>
				<Label htmlFor="entry-received-now">Recebido agora</Label>
			</div>
			{draft.receivedNow ? (
				<div className="grid gap-4 sm:grid-cols-2">
					<FormField
						label="Valor recebido"
						htmlFor="entry-received-amount"
						hint="O recebimento fica com a data do lançamento."
					>
						<MoneyInput
							// Untouched, it follows the entry's amount.
							key={
								draft.receivedCents === undefined
									? `follows-${draft.amountCents}`
									: "typed"
							}
							id="entry-received-amount"
							defaultCents={
								draft.receivedCents === undefined
									? draft.amountCents
									: draft.receivedCents
							}
							onCentsChange={(receivedCents) => change({ receivedCents })}
						/>
					</FormField>
					<FormField label="Forma de pagamento" htmlFor="entry-received-method">
						<OptionSelect
							id="entry-received-method"
							value={draft.paymentMethodId}
							emptyLabel="Não informada"
							options={paymentMethods}
							onChange={(event) =>
								change({ paymentMethodId: event.currentTarget.value })
							}
						/>
					</FormField>
				</div>
			) : null}
		</section>
	);
}

export function FormFooter({
	clinic,
	entry,
	error,
	onReload,
	pending,
	saveLabel,
}: {
	clinic: string;
	entry: EntryView | undefined;
	error: string | null;
	/** Set when the error is "changed elsewhere": offers to load the current version. */
	onReload: (() => void) | null;
	pending: boolean;
	saveLabel: string;
}) {
	return (
		<>
			{error ? (
				<div role="alert" className="flex flex-col items-start gap-2">
					<p className="text-sm text-destructive">{error}</p>
					{onReload ? (
						<Button type="button" size="sm" variant="outline" onClick={onReload}>
							Recarregar
						</Button>
					) : null}
				</div>
			) : null}
			<div className="flex justify-end gap-2">
				<Button variant="outline" disabled={pending} asChild>
					{entry ? (
						<Link
							to="/$clinic/lancamentos/$entryId"
							params={{ clinic, entryId: entry.id }}
						>
							Cancelar
						</Link>
					) : (
						<Link to="/$clinic/lancamentos" params={{ clinic }}>
							Cancelar
						</Link>
					)}
				</Button>
				<Button type="submit" disabled={pending}>
					{pending ? "Salvando…" : saveLabel}
				</Button>
			</div>
		</>
	);
}
