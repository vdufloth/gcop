import { Link } from "@tanstack/react-router";
import { ForecastSummary } from "../../../components/forecast-summary.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { InvoiceLine } from "../../../components/invoice-line.tsx";
import { MoneyInput } from "../../../components/money-input.tsx";
import { OptionSelect, type SelectOption } from "../../../components/option-select.tsx";
import {
	PatientPicker,
	type PickedPatient,
} from "../../../components/patient-picker.tsx";
import { PercentInput } from "../../../components/percent-input.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Label } from "../../../components/ui/label.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { useFollowKey } from "../../../components/use-follow-key.ts";
import type { IsoDate } from "../../../core/domain/dates.ts";
import { formatPercent } from "../../../core/domain/money.ts";
import type { AppointmentView } from "../../../core/use-cases/appointments.ts";
import {
	type AppointmentDraft,
	asksForInvoice,
	materialWithoutPartner,
	type PreviewTerms,
} from "./-appointment-draft.ts";

/** The groups of fields of the appointment form (`-appointment-form.tsx`). */

type Change = (changes: Partial<AppointmentDraft>) => void;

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
			<FormField label="Paciente" htmlFor="appointment-patient">
				<PatientPicker
					clinic={clinic}
					id="appointment-patient"
					selected={patient}
					onSelect={onPatient}
				/>
			</FormField>
			<FormField label="Procedimento" htmlFor="appointment-procedure">
				<OptionSelect
					id="appointment-procedure"
					name="procedureId"
					defaultValue={procedureId}
					emptyLabel="Não informado"
					options={procedures}
				/>
			</FormField>
		</>
	);
}

function commissionHint(hasPartner: boolean): string {
	if (!hasPartner) return "Sem parceiro não há comissão.";
	return "Percentual deste atendimento. Vazio = padrão do parceiro.";
}

function CommissionField({
	draft,
	change,
	hasPartner,
	terms,
}: {
	draft: AppointmentDraft;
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
			htmlFor="appointment-commission"
			hint={commissionHint(hasPartner)}
		>
			<PercentInput
				// Another partner brings another rate: start the field over.
				key={draft.partnerId}
				id="appointment-commission"
				defaultBps={hasPartner ? terms.untouchedRateBps : undefined}
				placeholder={placeholder}
				disabled={!hasPartner}
				aria-invalid={terms.commissionError !== null}
				aria-describedby={
					terms.commissionError ? "appointment-commission-error" : undefined
				}
				onChange={(event) => change({ commissionText: event.currentTarget.value })}
			/>
			{terms.commissionError ? (
				<p
					id="appointment-commission-error"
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
	appointment,
	invoiceCount,
	draft,
	change,
	partners,
	hasPartner,
	terms,
	today,
}: {
	appointment: AppointmentView | undefined;
	invoiceCount: number;
	draft: AppointmentDraft;
	change: Change;
	partners: SelectOption[];
	hasPartner: boolean;
	terms: PreviewTerms;
	today: IsoDate;
}) {
	return (
		<>
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Valor" htmlFor="appointment-amount">
					<MoneyInput
						id="appointment-amount"
						name="amount"
						defaultCents={appointment?.amountCents}
						onCentsChange={(amountCents) => change({ amountCents })}
						required
					/>
				</FormField>
				<FormField
					label="Material a repassar"
					htmlFor="appointment-material"
					hint="Material adiantado pelo parceiro."
				>
					<MoneyInput
						id="appointment-material"
						name="material"
						defaultCents={appointment?.materialCents || undefined}
						onCentsChange={(materialCents) => change({ materialCents })}
					/>
				</FormField>
			</div>
			<div className="grid gap-4 sm:grid-cols-2">
				<FormField label="Parceiro" htmlFor="appointment-partner">
					<OptionSelect
						id="appointment-partner"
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
					id="appointment-invoice"
					checked={draft.hasInvoice}
					onCheckedChange={(hasInvoice) => change({ hasInvoice })}
				/>
				<Label htmlFor="appointment-invoice">Com nota fiscal</Label>
			</div>
			{asksForInvoice(draft, appointment, invoiceCount) ? (
				<InvoiceLine
					draft={draft.invoice}
					totalCents={draft.amountCents}
					today={today}
					appointmentDate={draft.date}
					onChange={(invoice) => change({ invoice })}
				/>
			) : null}
			{draft.hasInvoice && !asksForInvoice(draft, appointment, invoiceCount) ? (
				<p className="text-sm text-muted-foreground">
					{invoiceCount > 0
						? "Mudar o valor aqui não muda as notas já registradas: elas ficam na página do atendimento."
						: "Nota ainda não emitida: registre na página do atendimento."}
				</p>
			) : null}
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
 * "Recebido agora" of a new appointment: a switch that reveals the payment method
 * and the amount (the appointment's own until something else is typed). The receipt
 * is dated as the appointment and saved together with it.
 */
export function ReceivedNowFields({
	draft,
	change,
	paymentMethods,
}: {
	draft: AppointmentDraft;
	change: Change;
	paymentMethods: SelectOption[];
}) {
	const follow = useFollowKey(draft.amountCents);
	return (
		<section
			aria-label="Recebido agora"
			className="flex flex-col gap-4 rounded-lg border p-4"
		>
			<div className="flex items-center gap-3">
				<Switch
					id="appointment-received-now"
					checked={draft.receivedNow}
					onCheckedChange={(receivedNow) =>
						change({ receivedNow, receivedCents: undefined })
					}
				/>
				<Label htmlFor="appointment-received-now">Recebido agora</Label>
			</div>
			{draft.receivedNow ? (
				<div className="grid gap-4 sm:grid-cols-2">
					<FormField
						label="Valor recebido"
						htmlFor="appointment-received-amount"
						hint="O recebimento fica com a data do atendimento."
					>
						<MoneyInput
							// Untouched, it follows the appointment's amount.
							key={follow.key}
							id="appointment-received-amount"
							defaultCents={
								draft.receivedCents === undefined
									? draft.amountCents
									: draft.receivedCents
							}
							onCentsChange={(receivedCents) => {
								follow.stop();
								change({ receivedCents });
							}}
						/>
					</FormField>
					<FormField label="Forma de pagamento" htmlFor="appointment-received-method">
						<OptionSelect
							id="appointment-received-method"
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
	appointment,
	error,
	onReload,
	pending,
	saveLabel,
}: {
	clinic: string;
	appointment: AppointmentView | undefined;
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
					{appointment ? (
						<Link
							to="/$clinic/atendimentos/$appointmentId"
							params={{ clinic, appointmentId: appointment.id }}
						>
							Cancelar
						</Link>
					) : (
						<Link to="/$clinic/atendimentos" params={{ clinic }}>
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
