import { Plus } from "lucide-react";
import { useState } from "react";
import { findPatients, getPatientRecord } from "../server/patients.functions.ts";
import { PatientDialog } from "./patient-dialog.tsx";
import { SearchPicker } from "./search-picker.tsx";
import { Button } from "./ui/button.tsx";

export interface PickedPatient {
	id: string;
	name: string;
}

/**
 * Picks a patient by typing part of the name, or registers a new one on the
 * spot. Inside a `<form>`, that form must ignore submit events whose target is
 * not itself: the registration dialog has its own form and React bubbles its
 * submit through the portal.
 *
 * Example: `<PatientPicker clinic={clinic} id="entry-patient" selected={patient}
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
	const [creating, setCreating] = useState(false);

	async function search(query: string): Promise<PickedPatient[]> {
		const found = await findPatients({
			data: { clinicSlug: clinic, input: { query } },
		});
		return found.patients.slice(0, 8);
	}

	async function selectCreated(patientId: string) {
		const patient = await getPatientRecord({
			data: { clinicSlug: clinic, input: { id: patientId } },
		});
		onSelect({ id: patient.id, name: patient.name });
	}

	return (
		<>
			<SearchPicker
				id={id}
				placeholder="Buscar paciente pelo nome"
				selected={selected}
				onSelect={onSelect}
				search={search}
				itemKey={(patient) => patient.id}
				renderItem={(patient) => patient.name}
				emptyText="Nenhum paciente encontrado."
				footer={
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="self-start"
						onClick={() => setCreating(true)}
					>
						<Plus aria-hidden="true" />
						Cadastrar novo paciente
					</Button>
				}
			/>
			<PatientDialog
				clinic={clinic}
				open={creating}
				onOpenChange={setCreating}
				onSaved={selectCreated}
			/>
		</>
	);
}
