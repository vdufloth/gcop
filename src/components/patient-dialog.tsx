import { useState } from "react";
import { EARLIEST_BIRTH_DATE } from "../core/domain/dates.ts";
import { TEXT_LIMITS } from "../core/domain/text.ts";
import { writtenPhone } from "../lib/written.ts";
import { addPatient } from "../server/patients.functions.ts";
import { CheckedInput } from "./checked-input.tsx";
import { FormDialog, failureOf, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { FormInput } from "./form-input.tsx";
import { HomonymWarning, type PatientIdentity } from "./homonym-warning.tsx";
import { LimitedInput, LimitedTextarea } from "./limited-field.tsx";
import { useClinicOptions } from "./use-clinic.ts";

/** Where each thing the server may refuse is typed. */
const FIELD_IDS = {
	name: "patient-name",
	birthDate: "patient-birth-date",
	guardianName: "patient-guardian-name",
	guardianPhone: "patient-guardian-phone",
	notes: "patient-notes",
};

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
 * Registers a patient with the short form; the rest of the registration is
 * filled in on the patient's page ("Editar cadastro"). A name another patient
 * already has triggers a warning that can be confirmed. `initialName` starts
 * the form, e.g. with what was just searched for.
 */
export function PatientDialog({
	clinic,
	initialName = "",
	open,
	onOpenChange,
	onSaved,
}: {
	clinic: string;
	initialName?: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onSaved: (patient: PatientIdentity) => void | Promise<void>;
}) {
	const { today } = useClinicOptions();
	const [duplicates, setDuplicates] = useState<PatientIdentity[]>([]);
	const allowDuplicate = duplicates.length > 0;

	function changeOpen(next: boolean) {
		setDuplicates([]);
		onOpenChange(next);
	}

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const result = await addPatient({
			data: { clinicSlug: clinic, input: { ...fieldsOf(form), allowDuplicate } },
		});
		if (!result.ok) return failureOf(result, FIELD_IDS);
		if (result.value.status === "duplicate") {
			setDuplicates(result.value.matches);
			return "stay";
		}
		await onSaved(result.value.patient);
		setDuplicates([]);
		return "done";
	}

	return (
		<FormDialog
			open={open}
			onOpenChange={changeOpen}
			title="Novo paciente"
			submitLabel={allowDuplicate ? "Cadastrar mesmo assim" : "Cadastrar"}
			onSubmit={submit}
		>
			<FormField label="Nome" htmlFor="patient-name">
				<LimitedInput
					id="patient-name"
					name="name"
					defaultValue={initialName}
					limit={TEXT_LIMITS.name}
					autoComplete="off"
					required
					data-missing="Informe o nome."
					// A different name needs a new duplicate check.
					onChange={() => setDuplicates([])}
				/>
			</FormField>
			{allowDuplicate ? (
				<HomonymWarning clinic={clinic} homonyms={duplicates} saveLabel="Cadastrar" />
			) : null}
			<FormField label="Data de nascimento" htmlFor="patient-birth-date">
				<FormInput
					id="patient-birth-date"
					name="birthDate"
					type="date"
					min={EARLIEST_BIRTH_DATE}
					max={today}
				/>
			</FormField>
			<FormField label="Responsável" htmlFor="patient-guardian-name">
				<LimitedInput
					id="patient-guardian-name"
					name="guardianName"
					limit={TEXT_LIMITS.name}
					autoComplete="off"
				/>
			</FormField>
			<FormField
				label="WhatsApp do responsável"
				htmlFor="patient-guardian-phone"
				hint="Com DDD. Ex.: (11) 98765-4321"
			>
				<CheckedInput
					id="patient-guardian-phone"
					name="guardianPhone"
					type="tel"
					inputMode="tel"
					check={writtenPhone}
					message="Informe o DDD e o número."
					autoComplete="off"
				/>
			</FormField>
			<FormField label="Observações" htmlFor="patient-notes">
				<LimitedTextarea
					id="patient-notes"
					name="notes"
					limit={TEXT_LIMITS.text}
					rows={3}
				/>
			</FormField>
		</FormDialog>
	);
}
