import { createFileRoute, redirect } from "@tanstack/react-router";
import { useRef } from "react";
import { BackLink } from "../../../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../../../components/clinic-not-found.tsx";
import { PageHeader } from "../../../../../../components/page-header.tsx";
import { formatDate } from "../../../../../../core/domain/dates.ts";
import { ageText } from "../../../../../../core/domain/patient.ts";
import { clinicHead } from "../../../../../../lib/page-title.ts";
import { getHealthFormRecord } from "../../../../../../server/health-forms.functions.ts";
import { HealthFormEditor } from "./-editor.tsx";

export const Route = createFileRoute(
	"/$clinic/pacientes/$patientId/fichas/$formId/preencher",
)({
	loader: {
		staleReloadMode: "blocking",
		handler: async ({ params }) => {
			const form = await getHealthFormRecord({
				data: { clinicSlug: params.clinic, input: { id: params.formId } },
			});
			// Completed meanwhile (in another tab, or by "back"): it is only read now.
			if (form.status === "completed") {
				throw redirect({
					to: "/$clinic/pacientes/$patientId/fichas/$formId",
					params,
					replace: true,
				});
			}
			return form;
		},
	},
	// A form must never open on an old copy: every opening waits for a fresh read.
	// `gcTime` alone is not enough, since the router compares it with the server's
	// clock, and a device running late would still show what it had.
	shouldReload: true,
	gcTime: 0,
	preloadGcTime: 0,
	preload: false,
	head: ({ match }) => clinicHead("Preencher ficha de saúde", match),
	component: FillHealthForm,
	notFoundComponent: ClinicNotFound,
});

function FillHealthForm() {
	const form = Route.useLoaderData();
	const { clinic, patientId } = Route.useParams();
	const { identity, previous, date } = form;
	/** In memory only: "Recarregar" makes the editor again, on the same step. */
	const place = useRef<{ formId: string; step: string } | null>(null);
	const about = [
		identity.name,
		ageText(identity.birthDate, date),
		previous ? `com as respostas de ${formatDate(previous.date)}` : null,
	];
	return (
		<section>
			<BackLink
				to="/$clinic/pacientes/$patientId"
				params={{ clinic, patientId }}
				search={{ tab: "ficha" }}
				accepts={(before) => before.get("tab") === "ficha"}
			>
				Fichas de saúde
			</BackLink>
			<PageHeader
				title={previous ? "Atualizar ficha de saúde" : "Preencher ficha de saúde"}
				description={about.filter(Boolean).join(" · ")}
			/>
			{/* Reloaded after a conflict: a newer version starts a fresh editor. */}
			<HealthFormEditor
				key={`${form.id}:${form.version}`}
				clinic={clinic}
				form={form}
				startAt={place.current?.formId === form.id ? place.current.step : undefined}
				onStep={(step) => {
					place.current = { formId: form.id, step };
				}}
			/>
		</section>
	);
}
