import { createFileRoute, isNotFound } from "@tanstack/react-router";
import { BackLink } from "../../../components/back-link.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import type { PickedPatient } from "../../../components/patient-picker.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getPatientRecord } from "../../../server/patients.functions.ts";
import { AppointmentForm } from "./-appointment-form.tsx";

/** Shortcuts from other screens preselect the patient. */
interface NewAppointmentSearch {
	patient?: string;
}

function validateSearch(search: Record<string, unknown>): NewAppointmentSearch {
	const id = (value: unknown) =>
		typeof value === "string" && value !== "" ? value.slice(0, 64) : undefined;
	return {
		patient: id(search.patient),
	};
}

/**
 * The patient a shortcut preselects. One that does not exist or is inactive is
 * left out: the form then opens with the patient still to pick.
 */
async function preselectedPatient(
	clinicSlug: string,
	id: string | undefined,
): Promise<PickedPatient | null> {
	if (!id) return null;
	try {
		const patient = await getPatientRecord({ data: { clinicSlug, input: { id } } });
		if (!patient.active) return null;
		const { name, guardianName, birthDate } = patient;
		return { id: patient.id, name, guardianName, birthDate };
	} catch (error) {
		if (isNotFound(error)) return null;
		throw error;
	}
}

export const Route = createFileRoute("/$clinic/atendimentos/novo")({
	validateSearch,
	loaderDeps: ({ search }) => ({ patient: search.patient }),
	loader: ({ params, deps }) => preselectedPatient(params.clinic, deps.patient),
	head: ({ match }) => clinicHead("Novo atendimento", match),
	component: NewAppointment,
});

function NewAppointment() {
	const patient = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const options = useClinicOptions();
	return (
		<section>
			<BackLink to="/$clinic/atendimentos" params={{ clinic }}>
				Atendimentos
			</BackLink>
			<PageHeader title="Novo atendimento" />
			<AppointmentForm
				clinic={clinic}
				options={options}
				start={{ patient: patient ?? undefined }}
			/>
		</section>
	);
}
