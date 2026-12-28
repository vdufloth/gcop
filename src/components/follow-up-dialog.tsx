import { useState } from "react";
import { formatDate, type IsoDate } from "../core/domain/dates.ts";
import {
	dueDateAfter,
	FOLLOW_UP_STATUS_LABELS,
	FOLLOW_UP_STATUSES,
	type FollowUpStatus,
	NEXT_VISIT_MONTHS,
	OPEN_FOLLOW_UP_STATUSES,
} from "../core/domain/follow-up.ts";
import { newId } from "../core/domain/id.ts";
import { TEXT_LIMITS } from "../core/domain/text.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { addFollowUp, saveFollowUp } from "../server/follow-ups.functions.ts";
import { FormDialog, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";
import { LimitedTextarea } from "./limited-field.tsx";
import { OptionSelect, type SelectOption } from "./option-select.tsx";
import { PatientPicker, type PickedPatient } from "./patient-picker.tsx";
import { Button } from "./ui/button.tsx";

/** Who a new follow-up is for, and the appointment it comes from, when known. */
export interface FollowUpTarget {
	patientId: string;
	patientName: string;
	appointment?: { id: string; date: IsoDate; procedureName: string | null };
}

/** What the dialog starts with, beyond the follow-up being edited. */
export interface FollowUpStart {
	dueDate?: IsoDate;
	status?: FollowUpStatus;
}

interface FollowUpDialogProps {
	clinic: string;
	today: IsoDate;
	/** New follow-up for a known patient; without it (and `followUp`) the dialog asks. */
	target?: FollowUpTarget;
	/** The follow-up being edited. */
	followUp?: FollowUpView;
	start?: FollowUpStart;
	title?: string;
	description?: string;
	cancelLabel?: string;
	onClose: () => void;
	onSaved: (saved: { status: FollowUpStatus }) => void | Promise<void>;
}

function statusOptions(statuses: readonly FollowUpStatus[]): SelectOption[] {
	return statuses.map((value) => ({ value, label: FOLLOW_UP_STATUS_LABELS[value] }));
}

/** Where each thing the server may refuse is typed. */
const FIELD_IDS = { dueDate: "follow-up-due-date", notes: "follow-up-notes" };

/** The status chosen in the form, or null when it is not one the app knows. */
export function statusIn(form: FormData): FollowUpStatus | null {
	const chosen = form.get("status");
	return FOLLOW_UP_STATUSES.find((status) => status === chosen) ?? null;
}

/**
 * The hint under the due date: where the one-tap choices count from.
 *
 * Example: `shortcutsHint("2027-03-10", true)` → `"Opcional. Os atalhos contam a
 * partir do atendimento (10/03/2027)."`.
 */
export function shortcutsHint(from: IsoDate, fromAppointment: boolean): string {
	const origin = fromAppointment ? "do atendimento" : "de hoje";
	return `Opcional. Os atalhos contam a partir ${origin} (${formatDate(from)}).`;
}

function targetText(target: FollowUpTarget): string {
	if (!target.appointment) return target.patientName;
	const origin = `atendimento de ${formatDate(target.appointment.date)}`;
	const procedure = target.appointment.procedureName;
	return [target.patientName, origin, procedure].filter(Boolean).join(" · ");
}

/**
 * Plans a follow-up, or edits `followUp` when it is given (date, status and
 * notes). The date is optional and has one-tap choices of 3, 4 and 6 months
 * after the origin appointment, or after today. A new follow-up carries an id
 * made when the dialog opens, so a repeated save gives one follow-up.
 *
 * Mount it only while it is open, so each opening starts clean:
 * `{adding ? <FollowUpDialog clinic={clinic} today={today} onClose={close}
 * onSaved={reload} /> : null}`.
 */
export function FollowUpDialog({
	clinic,
	today,
	target,
	followUp,
	start,
	title,
	description,
	cancelLabel,
	onClose,
	onSaved,
}: FollowUpDialogProps) {
	const [newFollowUpId] = useState(() => newId());
	const [patient, setPatient] = useState<PickedPatient | null>(null);
	const [dueDate, setDueDate] = useState(start?.dueDate ?? followUp?.dueDate ?? "");
	const monthsFrom = target?.appointment?.date ?? today;

	async function save(fields: {
		dueDate: string;
		status: FollowUpStatus;
		notes: string;
	}) {
		if (followUp) {
			const { id, version } = followUp;
			return saveFollowUp({
				data: { clinicSlug: clinic, input: { id, version, ...fields } },
			});
		}
		const link = target
			? { patientId: target.patientId, appointmentId: target.appointment?.id }
			: { patientId: patient?.id };
		// A new follow-up is open; the select offers only these two.
		const status: "scheduled" | "unscheduled" =
			fields.status === "scheduled" ? "scheduled" : "unscheduled";
		const input = { id: newFollowUpId, ...link, ...fields, status };
		return addFollowUp({ data: { clinicSlug: clinic, input } });
	}

	async function submit(form: FormData): Promise<SubmitOutcome> {
		if (!followUp && !target && !patient) return { error: "Escolha o paciente." };
		const status = statusIn(form);
		if (status === null) return { error: "Situação inválida. Recarregue a página." };
		const notes = String(form.get("notes") ?? "");
		const result = await save({ dueDate, status, notes });
		if (!result.ok) return failureOf(result, FIELD_IDS);
		await onSaved({ status });
		return "done";
	}

	return (
		<FormDialog
			open
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title={title ?? (followUp ? "Editar retorno" : "Novo retorno")}
			description={description}
			cancelLabel={cancelLabel}
			onSubmit={submit}
		>
			<FollowUpWho
				clinic={clinic}
				fixed={followUp ? followUp.patientName : target ? targetText(target) : null}
				patient={patient}
				onPick={setPatient}
			/>
			<FormField
				label="Data prevista"
				htmlFor="follow-up-due-date"
				hint={shortcutsHint(monthsFrom, target?.appointment !== undefined)}
			>
				<FormInput
					id="follow-up-due-date"
					name="dueDate"
					type="date"
					value={dueDate}
					onChange={(event) => setDueDate(event.currentTarget.value)}
				/>
				<DueDateShortcuts from={monthsFrom} value={dueDate} onChange={setDueDate} />
			</FormField>
			<FormField
				label="Situação"
				htmlFor="follow-up-status"
				hint="“Agendado” pede a data prevista: é o dia em que a consulta está marcada."
			>
				<OptionSelect
					id="follow-up-status"
					name="status"
					defaultValue={start?.status ?? followUp?.status ?? "unscheduled"}
					options={statusOptions(
						followUp ? FOLLOW_UP_STATUSES : OPEN_FOLLOW_UP_STATUSES,
					)}
				/>
			</FormField>
			<FormField label="Observações" htmlFor="follow-up-notes">
				<LimitedTextarea
					id="follow-up-notes"
					name="notes"
					defaultValue={followUp?.notes ?? ""}
					limit={TEXT_LIMITS.text}
					rows={2}
				/>
			</FormField>
		</FormDialog>
	);
}

/** The patient of the follow-up: a fixed line, or the picker for a new one. */
function FollowUpWho({
	clinic,
	fixed,
	patient,
	onPick,
}: {
	clinic: string;
	fixed: string | null;
	patient: PickedPatient | null;
	onPick: (patient: PickedPatient | null) => void;
}) {
	if (fixed !== null) {
		return <p className="rounded-md border px-3 py-2 text-sm break-words">{fixed}</p>;
	}
	return (
		<FormField label="Paciente" htmlFor="follow-up-patient" errorInside>
			<PatientPicker
				clinic={clinic}
				id="follow-up-patient"
				selected={patient}
				onSelect={onPick}
			/>
		</FormField>
	);
}

/** One-tap due dates: 3, 4 and 6 months after `from`, and "Sem data". */
function DueDateShortcuts({
	from,
	value,
	onChange,
}: {
	from: IsoDate;
	value: string;
	onChange: (dueDate: string) => void;
}) {
	return (
		<div className="flex flex-wrap gap-2">
			{NEXT_VISIT_MONTHS.map((months) => {
				const date = dueDateAfter(from, months);
				return (
					<Button
						key={months}
						type="button"
						size="sm"
						variant={value === date ? "default" : "outline"}
						aria-pressed={value === date}
						onClick={() => onChange(date)}
					>
						{months} meses
					</Button>
				);
			})}
			<Button
				type="button"
				size="sm"
				variant={value === "" ? "default" : "outline"}
				aria-pressed={value === ""}
				onClick={() => onChange("")}
			>
				Sem data
			</Button>
		</div>
	);
}
