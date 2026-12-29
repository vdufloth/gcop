import { createFileRoute } from "@tanstack/react-router";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { clinicHead } from "../../../../lib/page-title.ts";
import { getPatientRecord } from "../../../../server/patients.functions.ts";
import { RegistrationForm } from "./-registration-form.tsx";

export const Route = createFileRoute("/$clinic/pacientes/$patientId/editar")({
	loader: {
		staleReloadMode: "blocking",
		handler: ({ params }) =>
			getPatientRecord({
				data: { clinicSlug: params.clinic, input: { id: params.patientId } },
			}),
	},
	// A form must never open on an old copy: every opening waits for a fresh read.
	// `gcTime` alone is not enough, since the router compares it with the server's
	// clock, and a device running late would still show what it had.
	shouldReload: true,
	gcTime: 0,
	preloadGcTime: 0,
	preload: false,
	head: ({ match }) => clinicHead("Editar cadastro", match),
	component: EditRegistration,
	notFoundComponent: ClinicNotFound,
});

function EditRegistration() {
	const patient = Route.useLoaderData();
	const { clinic, patientId } = Route.useParams();
	return (
		<section>
			<BackLink to="/$clinic/pacientes/$patientId" params={{ clinic, patientId }}>
				{patient.name}
			</BackLink>
			<PageHeader title="Editar cadastro" description="Só o nome é obrigatório." />
			{/* Another patient, or a newer version of this one, starts a fresh form. */}
			<RegistrationForm
				key={`${patient.id}:${patient.version}`}
				clinic={clinic}
				patient={patient}
			/>
		</section>
	);
}
