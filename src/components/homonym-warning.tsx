import { Link } from "@tanstack/react-router";
import { patientHint } from "../core/domain/patient.ts";

/** Enough of a patient to show or pick it, and to tell it from a homonym. */
export interface PatientIdentity {
	id: string;
	name: string;
	birthDate: string | null;
	guardianName: string | null;
}

/**
 * Says that other patients already have the name being saved, with a link to
 * each. The form then offers "<saveLabel> mesmo assim".
 *
 * Example: `<HomonymWarning clinic={clinic} homonyms={matches} saveLabel="Salvar" />`.
 */
export function HomonymWarning({
	clinic,
	homonyms,
	saveLabel,
}: {
	clinic: string;
	homonyms: PatientIdentity[];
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
	patient: Omit<PatientIdentity, "id" | "name">;
}) {
	const hint = patientHint(patient);
	return hint ? (
		<span className="block text-muted-foreground break-words">{hint}</span>
	) : null;
}
