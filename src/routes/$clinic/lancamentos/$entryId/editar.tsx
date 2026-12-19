import { createFileRoute } from "@tanstack/react-router";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import {
	getEntryDetail,
	getEntryOptions,
} from "../../../../server/entries.functions.ts";
import { EntryForm } from "../-entry-form.tsx";

export const Route = createFileRoute("/$clinic/lancamentos/$entryId/editar")({
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const [detail, options] = await Promise.all([
			getEntryDetail({ data: { clinicSlug, input: { id: params.entryId } } }),
			getEntryOptions({ data: { clinicSlug } }),
		]);
		return { entry: detail.entry, options };
	},
	component: EditEntry,
	notFoundComponent: RecordNotFound,
});

function RecordNotFound() {
	const { clinic } = Route.useParams();
	return <ClinicNotFound clinic={clinic} />;
}

function EditEntry() {
	const { entry, options } = Route.useLoaderData();
	const { clinic, entryId } = Route.useParams();
	return (
		<section>
			<BackLink to="/$clinic/lancamentos/$entryId" params={{ clinic, entryId }}>
				Lançamento
			</BackLink>
			<PageHeader
				title="Editar lançamento"
				description="A alíquota de imposto continua a da criação do lançamento."
			/>
			{/* The form keeps its own state: a different entry needs a fresh one. */}
			<EntryForm key={entry.id} clinic={clinic} options={options} entry={entry} />
		</section>
	);
}
