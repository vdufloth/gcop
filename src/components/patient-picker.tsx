import { Plus } from "lucide-react";
import { useState } from "react";
import { signInUnlessDeclined } from "../lib/session-gate.ts";
import { findPatientChoices } from "../server/patients.functions.ts";
import { signInFetch } from "../server/sign-in-fetch.ts";
import { PatientHintLine, type PatientIdentity } from "./homonym-warning.tsx";
import { PatientDialog } from "./patient-dialog.tsx";
import { SearchPicker } from "./search-picker.tsx";
import { Button } from "./ui/button.tsx";

/** The patient chosen, with what tells it apart from a homonym. */
export type PickedPatient = PatientIdentity;

function PatientOption({ patient }: { patient: PickedPatient }) {
	return (
		<span className="flex flex-col">
			<span className="font-medium break-words">{patient.name}</span>
			<PatientHintLine patient={patient} />
		</span>
	);
}

/**
 * Picks an active patient by typing part of the patient's or the guardian's
 * name, or registers a new one
 * on the spot, starting from what was typed. Homonyms are told apart by the
 * guardian's name or the birth date on a second line. Inside a `<form>`, that
 * form must ignore submit events whose target is not itself: the registration
 * dialog has its own form and React bubbles its submit through the portal.
 *
 * Example: `<PatientPicker clinic={clinic} id="appointment-patient" selected={patient}
 * onSelect={setPatient} />`.
 */
export function PatientPicker({
	clinic,
	id,
	selected,
	onSelect,
}: {
	clinic: string;
	id: string;
	selected: PickedPatient | null;
	onSelect: (patient: PickedPatient | null) => void;
}) {
	/** The name to start the registration with; null while the dialog is closed. */
	const [creatingName, setCreatingName] = useState<string | null>(null);

	async function search(query: string, asked: boolean): Promise<PickedPatient[]> {
		return findPatientChoices({
			data: { clinicSlug: clinic, input: { query } },
			fetch: asked ? undefined : signInFetch({ signIn: signInUnlessDeclined }),
		});
	}

	return (
		<>
			<SearchPicker
				id={id}
				placeholder="Buscar pelo nome do paciente ou do responsável"
				selected={selected}
				onSelect={onSelect}
				search={search}
				itemKey={(patient) => patient.id}
				renderItem={(patient) => <PatientOption patient={patient} />}
				emptyText="Nenhum paciente encontrado."
				missingText="Escolha o paciente."
				footer={(query) => (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="self-start"
						onClick={() => setCreatingName(query.trim())}
					>
						<Plus aria-hidden="true" />
						Cadastrar novo paciente
					</Button>
				)}
			/>
			{creatingName === null ? null : (
				<PatientDialog
					clinic={clinic}
					initialName={creatingName}
					open
					onOpenChange={(open) => {
						if (!open) setCreatingName(null);
					}}
					onSaved={onSelect}
				/>
			)}
		</>
	);
}
