import { createFileRoute } from "@tanstack/react-router";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { clinicHead } from "../../../../lib/page-title.ts";
import { getAppointmentDetail } from "../../../../server/appointments.functions.ts";
import { getInvoicesOf } from "../../../../server/invoices.functions.ts";
import { AppointmentForm } from "../-appointment-form.tsx";

export const Route = createFileRoute("/$clinic/atendimentos/$appointmentId/editar")({
	loader: {
		staleReloadMode: "blocking",
		handler: async ({ params }) => {
			const { clinic: clinicSlug, appointmentId } = params;
			const [detail, invoices] = await Promise.all([
				getAppointmentDetail({ data: { clinicSlug, input: { id: appointmentId } } }),
				getInvoicesOf({
					data: { clinicSlug, input: { of: "appointment", appointmentId } },
				}),
			]);
			return {
				appointment: detail.appointment,
				receiptCount: detail.receipts.length,
				invoiceCount: invoices.length,
			};
		},
	},
	// A form must never open on an old copy: every opening waits for a fresh read.
	// `gcTime` alone is not enough, since the router compares it with the server's
	// clock, and a device running late would still show what it had.
	shouldReload: true,
	gcTime: 0,
	preloadGcTime: 0,
	preload: false,
	head: ({ match }) => clinicHead("Editar atendimento", match),
	component: EditAppointment,
	notFoundComponent: ClinicNotFound,
});

function EditAppointment() {
	const { appointment, receiptCount, invoiceCount } = Route.useLoaderData();
	const { clinic, appointmentId } = Route.useParams();
	const options = useClinicOptions();
	return (
		<section>
			<BackLink
				to="/$clinic/atendimentos/$appointmentId"
				params={{ clinic, appointmentId }}
			>
				Atendimento
			</BackLink>
			<PageHeader
				title="Editar atendimento"
				description="A prévia usa a alíquota de imposto da criação do atendimento."
			/>
			{/*
			 * The form keeps its own state: another appointment, or a newer version of
			 * this one (reloaded after "alterado em outra tela"), needs a fresh one.
			 */}
			<AppointmentForm
				key={`${appointment.id}:${appointment.version}`}
				clinic={clinic}
				options={options}
				appointment={appointment}
				receiptCount={receiptCount}
				invoiceCount={invoiceCount}
			/>
		</section>
	);
}
