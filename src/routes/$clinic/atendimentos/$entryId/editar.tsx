import { createFileRoute } from "@tanstack/react-router";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { useClinicOptions } from "../../../../components/use-clinic.ts";
import { clinicHead } from "../../../../lib/page-title.ts";
import { getEntryDetail } from "../../../../server/entries.functions.ts";
import { getInvoicesOf } from "../../../../server/invoices.functions.ts";
import { EntryForm } from "../-entry-form.tsx";

export const Route = createFileRoute("/$clinic/atendimentos/$entryId/editar")({
	loader: {
		staleReloadMode: "blocking",
		handler: async ({ params }) => {
			const { clinic: clinicSlug, entryId } = params;
			const [detail, invoices] = await Promise.all([
				getEntryDetail({ data: { clinicSlug, input: { id: entryId } } }),
				getInvoicesOf({ data: { clinicSlug, input: { of: "entry", entryId } } }),
			]);
			return {
				entry: detail.entry,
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
	component: EditEntry,
	notFoundComponent: ClinicNotFound,
});

function EditEntry() {
	const { entry, receiptCount, invoiceCount } = Route.useLoaderData();
	const { clinic, entryId } = Route.useParams();
	const options = useClinicOptions();
	return (
		<section>
			<BackLink to="/$clinic/atendimentos/$entryId" params={{ clinic, entryId }}>
				Atendimento
			</BackLink>
			<PageHeader
				title="Editar atendimento"
				description="A prévia usa a alíquota de imposto da criação do atendimento."
			/>
			{/*
			 * The form keeps its own state: another entry, or a newer version of
			 * this one (reloaded after "alterado em outra tela"), needs a fresh one.
			 */}
			<EntryForm
				key={`${entry.id}:${entry.version}`}
				clinic={clinic}
				options={options}
				entry={entry}
				receiptCount={receiptCount}
				invoiceCount={invoiceCount}
			/>
		</section>
	);
}
