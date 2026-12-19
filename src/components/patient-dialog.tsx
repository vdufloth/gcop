import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { formatPhone } from "../core/domain/phone.ts";
import { addPatient, savePatient } from "../server/patients.functions.ts";
import { FormDialog, type SubmitOutcome } from "./form-dialog.tsx";
import { FormField } from "./form-field.tsx";
import { Input } from "./ui/input.tsx";
import { Textarea } from "./ui/textarea.tsx";

export interface PatientFormValues {
	id: string;
	name: string;
	birthDate: string | null;
	guardianName: string | null;
	guardianPhone: string | null;
	notes: string | null;
}

/**
 * Creates a patient, or edits `patient` when it is given. On create, a
 * patient with the same name triggers a warning that can be confirmed.
 */
export function PatientDialog({
	clinic,
	patient,
	open,
	onOpenChange,
	onSaved,
}: {
	clinic: string;
	patient?: PatientFormValues;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onSaved: (patientId: string) => void | Promise<void>;
}) {
	const [duplicates, setDuplicates] = useState<{ id: string; name: string }[]>([]);

	function changeOpen(next: boolean) {
		setDuplicates([]);
		onOpenChange(next);
	}

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fields = {
			name: String(form.get("name") ?? ""),
			birthDate: String(form.get("birthDate") ?? ""),
			guardianName: String(form.get("guardianName") ?? ""),
			guardianPhone: String(form.get("guardianPhone") ?? ""),
			notes: String(form.get("notes") ?? ""),
		};

		if (patient) {
			const result = await savePatient({
				data: { clinicSlug: clinic, input: { id: patient.id, ...fields } },
			});
			if (!result.ok) return { error: result.message };
			await onSaved(patient.id);
			return "done";
		}

		const result = await addPatient({
			data: {
				clinicSlug: clinic,
				input: { ...fields, allowDuplicate: duplicates.length > 0 },
			},
		});
		if (!result.ok) return { error: result.message };
		if (result.value.status === "duplicate") {
			setDuplicates(result.value.matches.map(({ id, name }) => ({ id, name })));
			return "stay";
		}
		setDuplicates([]);
		await onSaved(result.value.id);
		return "done";
	}

	return (
		<FormDialog
			open={open}
			onOpenChange={changeOpen}
			title={patient ? "Editar paciente" : "Novo paciente"}
			submitLabel={
				patient
					? "Salvar"
					: duplicates.length > 0
						? "Cadastrar mesmo assim"
						: "Cadastrar"
			}
			onSubmit={submit}
		>
			<FormField label="Nome" htmlFor="patient-name">
				<Input
					id="patient-name"
					name="name"
					defaultValue={patient?.name ?? ""}
					maxLength={120}
					autoComplete="off"
					required
					// A different name needs a new duplicate check.
					onChange={() => setDuplicates([])}
				/>
			</FormField>
			{duplicates.length > 0 ? (
				<div role="alert" className="rounded-md border border-amber-500/50 p-3 text-sm">
					<p className="font-medium">Já existe paciente com esse nome:</p>
					<ul className="mt-1 list-disc pl-5">
						{duplicates.map((duplicate) => (
							<li key={duplicate.id}>
								<Link
									to="/$clinic/pacientes/$patientId"
									params={{ clinic, patientId: duplicate.id }}
									className="underline"
								>
									{duplicate.name}
								</Link>
							</li>
						))}
					</ul>
					<p className="mt-2 text-muted-foreground">
						Se for outra pessoa, confirme em “Cadastrar mesmo assim”.
					</p>
				</div>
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
				<Input
					id="patient-guardian-name"
					name="guardianName"
					defaultValue={patient?.guardianName ?? ""}
					maxLength={120}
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
				<Textarea
					id="patient-notes"
					name="notes"
					defaultValue={patient?.notes ?? ""}
					maxLength={2000}
					rows={3}
				/>
			</FormField>
		</FormDialog>
	);
}
