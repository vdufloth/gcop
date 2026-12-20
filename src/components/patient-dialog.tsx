import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { patientHint } from "../core/domain/patient.ts";
import { formatPhone } from "../core/domain/phone.ts";
import { TEXT_LIMITS } from "../core/domain/text.ts";
import { addPatient, savePatient } from "../server/patients.functions.ts";
import { FormDialog, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { LimitedInput, LimitedTextarea } from "./limited-field.tsx";
import { Input } from "./ui/input.tsx";

export interface PatientFormValues {
	id: string;
	/** The version the screen loaded; the edit is refused if it moved on. */
	version: number;
	name: string;
	birthDate: string | null;
	guardianName: string | null;
	guardianPhone: string | null;
	notes: string | null;
}

/** What the dialog hands back: enough to show or pick the patient without another read. */
export interface SavedPatient {
	id: string;
	name: string;
	birthDate: string | null;
	guardianName: string | null;
}

interface Homonym extends SavedPatient {}

function fieldsOf(form: FormData) {
	const text = (name: string) => String(form.get(name) ?? "");
	return {
		name: text("name"),
		birthDate: text("birthDate"),
		guardianName: text("guardianName"),
		guardianPhone: text("guardianPhone"),
		notes: text("notes"),
	};
}

/**
 * Creates a patient, or edits `patient` when it is given. A name another
 * patient already has (on create, or after a rename) triggers a warning that
 * can be confirmed. `initialName` prefills a new patient, e.g. with what was
 * just searched for.
 */
export function PatientDialog({
	clinic,
	patient,
	initialName = "",
	open,
	onOpenChange,
	onSaved,
}: {
	clinic: string;
	patient?: PatientFormValues;
	initialName?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onSaved: (patient: SavedPatient) => void | Promise<void>;
}) {
	const [duplicates, setDuplicates] = useState<Homonym[]>([]);
	const allowDuplicate = duplicates.length > 0;

	function changeOpen(next: boolean) {
		setDuplicates([]);
		onOpenChange(next);
	}

	async function update(
		current: PatientFormValues,
		fields: ReturnType<typeof fieldsOf>,
	): Promise<SubmitOutcome> {
		const { id, version } = current;
		const result = await savePatient({
			data: { clinicSlug: clinic, input: { id, version, ...fields, allowDuplicate } },
		});
		if (!result.ok) return failureOf(result);
		if (result.value.status === "duplicate") {
			setDuplicates(result.value.matches);
			return "stay";
		}
		await onSaved({
			id,
			name: fields.name.trim(),
			birthDate: fields.birthDate || null,
			guardianName: fields.guardianName.trim() || null,
		});
		return "done";
	}

	async function create(fields: ReturnType<typeof fieldsOf>): Promise<SubmitOutcome> {
		const result = await addPatient({
			data: { clinicSlug: clinic, input: { ...fields, allowDuplicate } },
		});
		if (!result.ok) return failureOf(result);
		if (result.value.status === "duplicate") {
			setDuplicates(result.value.matches);
			return "stay";
		}
		await onSaved(result.value.patient);
		return "done";
	}

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fields = fieldsOf(form);
		const outcome = patient ? await update(patient, fields) : await create(fields);
		if (outcome === "done") setDuplicates([]);
		return outcome;
	}

	const saveLabel = patient ? "Salvar" : "Cadastrar";
	return (
		<FormDialog
			open={open}
			onOpenChange={changeOpen}
			title={patient ? "Editar paciente" : "Novo paciente"}
			submitLabel={allowDuplicate ? `${saveLabel} mesmo assim` : saveLabel}
			onSubmit={submit}
		>
			<FormField label="Nome" htmlFor="patient-name">
				<LimitedInput
					id="patient-name"
					name="name"
					defaultValue={patient?.name ?? initialName}
					limit={TEXT_LIMITS.name}
					autoComplete="off"
					required
					// A different name needs a new duplicate check.
					onChange={() => setDuplicates([])}
				/>
			</FormField>
			{allowDuplicate ? (
				<HomonymWarning clinic={clinic} homonyms={duplicates} saveLabel={saveLabel} />
			) : null}
			<FormField label="Data de nascimento" htmlFor="patient-birth-date">
				<Input
					id="patient-birth-date"
					name="birthDate"
					type="date"
					defaultValue={patient?.birthDate ?? ""}
				/>
			</FormField>
			<FormField label="Responsável" htmlFor="patient-guardian-name">
				<LimitedInput
					id="patient-guardian-name"
					name="guardianName"
					defaultValue={patient?.guardianName ?? ""}
					limit={TEXT_LIMITS.name}
					autoComplete="off"
				/>
			</FormField>
			<FormField
				label="WhatsApp do responsável"
				htmlFor="patient-guardian-phone"
				hint="Com DDD. Ex.: (11) 98765-4321"
			>
				<Input
					id="patient-guardian-phone"
					name="guardianPhone"
					type="tel"
					inputMode="tel"
					defaultValue={
						patient?.guardianPhone ? formatPhone(patient.guardianPhone) : ""
					}
					autoComplete="off"
				/>
			</FormField>
			<FormField label="Observações" htmlFor="patient-notes">
				<LimitedTextarea
					id="patient-notes"
					name="notes"
					defaultValue={patient?.notes ?? ""}
					limit={TEXT_LIMITS.text}
					rows={3}
				/>
			</FormField>
		</FormDialog>
	);
}

function HomonymWarning({
	clinic,
	homonyms,
	saveLabel,
}: {
	clinic: string;
	homonyms: Homonym[];
	saveLabel: string;
}) {
	return (
		<div role="alert" className="rounded-md border border-amber-500/50 p-3 text-sm">
			<p className="font-medium">Já existe paciente com esse nome:</p>
			<ul className="mt-1 list-disc pl-5">
				{homonyms.map((homonym) => (
					<li key={homonym.id} className="break-words">
						<Link
							to="/$clinic/pacientes/$patientId"
							params={{ clinic, patientId: homonym.id }}
							className="underline"
						>
							{homonym.name}
						</Link>
						<PatientHintLine patient={homonym} />
					</li>
				))}
			</ul>
			<p className="mt-2 text-muted-foreground">
				Se for outra pessoa, confirme em “{saveLabel} mesmo assim”.
			</p>
		</div>
	);
}

/** The guardian or birth date of a patient, as a muted second line; nothing without either. */
export function PatientHintLine({
	patient,
}: {
	patient: Omit<SavedPatient, "id" | "name">;
}) {
	const hint = patientHint(patient);
	return hint ? (
		<span className="block text-muted-foreground break-words">{hint}</span>
	) : null;
}
