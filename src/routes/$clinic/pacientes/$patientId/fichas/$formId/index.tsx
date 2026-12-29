import { createFileRoute, redirect } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import { BackLink } from "../../../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../../../components/clinic-not-found.tsx";
import { PageHeader } from "../../../../../../components/page-header.tsx";
import { Button } from "../../../../../../components/ui/button.tsx";
import { formatDate } from "../../../../../../core/domain/dates.ts";
import { clinicHead } from "../../../../../../lib/page-title.ts";
import { printPage } from "../../../../../../lib/print-page.ts";
import { getHealthFormRecord } from "../../../../../../server/health-forms.functions.ts";
import {
	archivedText,
	completionText,
	respondentText,
} from "../../-health-form-labels.ts";
import { ArchiveButton } from "../../-health-forms.tsx";
import { HealthFormPrintStyle } from "./-print-style.tsx";
import { HealthFormSheet } from "./-sheet.tsx";

export const Route = createFileRoute("/$clinic/pacientes/$patientId/fichas/$formId/")({
	loader: async ({ params }) => {
		const form = await getHealthFormRecord({
			data: { clinicSlug: params.clinic, input: { id: params.formId } },
		});
		// Only a completed form goes to paper.
		if (form.status === "draft") {
			throw redirect({
				to: "/$clinic/pacientes/$patientId/fichas/$formId/preencher",
				params,
				replace: true,
			});
		}
		return form;
	},
	// The tab's title names the saved PDF: never the patient's name.
	head: ({ match }) => clinicHead("Ficha de saúde", match),
	component: HealthFormPage,
	notFoundComponent: ClinicNotFound,
});

function HealthFormPage() {
	const form = Route.useLoaderData();
	const { clinic, patientId } = Route.useParams();
	const about = [
		form.identity.name,
		form.completion ? `Concluída ${completionText(form.completion, form.date)}` : null,
		`Respondida por ${respondentText(form.respondent)}`,
		archivedText(form.archivedOn),
	];
	return (
		<section>
			<HealthFormPrintStyle name={form.identity.name} date={form.date} />
			<div className="print:hidden">
				<BackLink
					to="/$clinic/pacientes/$patientId"
					params={{ clinic, patientId }}
					search={{ tab: "ficha" }}
					accepts={(before) => before.get("tab") === "ficha"}
				>
					Fichas de saúde
				</BackLink>
				<PageHeader
					title={`Ficha de ${formatDate(form.date)}`}
					description={about.filter(Boolean).join(" · ")}
				/>
				<div className="mb-4 flex flex-wrap gap-2">
					<Button size="sm" onClick={printPage}>
						<Printer aria-hidden="true" />
						Imprimir / salvar PDF
					</Button>
					<ArchiveButton clinic={clinic} form={form} />
				</div>
			</div>
			<HealthFormSheet form={form} />
		</section>
	);
}
