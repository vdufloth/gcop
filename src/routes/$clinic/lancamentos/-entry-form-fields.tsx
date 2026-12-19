import { Link } from "@tanstack/react-router";
import { ForecastSummary } from "../../../components/forecast-summary.tsx";
import { FormField } from "../../../components/form-field.tsx";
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
import type { EntryView } from "../../../core/use-cases/entries.ts";
import type { EntryDraft, PreviewTerms } from "./-entry-draft.ts";

/** The groups of fields of the entry form (`-entry-form.tsx`). */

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
					<Input
						id="entry-description"
						name="description"
						defaultValue={description}
						maxLength={2000}
						autoComplete="off"
					/>
				</FormField>
				<FormField label="Horas" htmlFor="entry-hours">
					<Input
						id="entry-hours"
						name="hours"
						type="text"
						inputMode="decimal"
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
	change: (changes: Partial<EntryDraft>) => void;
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
				<FormField
					label="Comissão"
					htmlFor="entry-commission"
					hint={
						hasPartner
							? "Percentual deste lançamento. Mude só se for diferente do combinado."
							: "Sem parceiro não há comissão."
					}
				>
					<PercentInput
						// Another partner brings another rate: start the field over.
						key={draft.partnerId}
						id="entry-commission"
						defaultBps={hasPartner ? terms.untouchedRateBps : undefined}
						disabled={!hasPartner}
						onChange={(event) => change({ commissionText: event.currentTarget.value })}
					/>
				</FormField>
			</div>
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
					forecast={terms.preview}
					hasInvoice={draft.hasInvoice}
					taxRateBps={terms.taxRateBps}
					commissionRateBps={terms.commissionRateBps}
				/>
			</section>
		</>
	);
}

export function FormFooter({
	clinic,
	entry,
	error,
	pending,
}: {
	clinic: string;
	entry: EntryView | undefined;
	error: string | null;
	pending: boolean;
}) {
	return (
		<>
			{error ? (
				<p role="alert" className="text-sm text-destructive">
					{error}
				</p>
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
					{pending ? "Salvando…" : "Salvar"}
				</Button>
			</div>
		</>
	);
}
