import { createFileRoute } from "@tanstack/react-router";
import { BackLink } from "../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../components/clinic-not-found.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import type { EntryKind } from "../../../core/domain/entry.ts";
import { getEntryOptions } from "../../../server/entries.functions.ts";
import { getPatientRecord } from "../../../server/patients.functions.ts";
import { EntryForm } from "./-entry-form.tsx";

/** Shortcuts from other screens preselect the kind, the payer or the patient. */
interface NewEntrySearch {
	kind?: EntryKind;
	payer?: string;
	patient?: string;
}

function validateSearch(search: Record<string, unknown>): NewEntrySearch {
	const id = (value: unknown) =>
		typeof value === "string" && value !== "" ? value.slice(0, 64) : undefined;
	return {
		kind:
			search.kind === "contract" || search.kind === "appointment"
				? search.kind
				: undefined,
		payer: id(search.payer),
		patient: id(search.patient),
	};
}

export const Route = createFileRoute("/$clinic/lancamentos/novo")({
	validateSearch,
	loaderDeps: ({ search }) => ({ patient: search.patient }),
	loader: async ({ params, deps }) => {
		const clinicSlug = params.clinic;
		const [options, patient] = await Promise.all([
			getEntryOptions({ data: { clinicSlug } }),
			deps.patient
				? getPatientRecord({ data: { clinicSlug, input: { id: deps.patient } } })
				: null,
		]);
		return { options, patient: patient && { id: patient.id, name: patient.name } };
	},
	component: NewEntry,
	notFoundComponent: RecordNotFound,
});

function RecordNotFound() {
	const { clinic } = Route.useParams();
	return <ClinicNotFound clinic={clinic} />;
}

function NewEntry() {
	const { options, patient } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	return (
		<section>
			<BackLink to="/$clinic/lancamentos" params={{ clinic }}>
				Lançamentos
			</BackLink>
			<PageHeader title="Novo lançamento" />
			<EntryForm
				clinic={clinic}
				options={options}
				start={{
					kind: search.kind ?? (search.payer ? "contract" : undefined),
					payerId: search.payer,
					patient: patient ?? undefined,
				}}
			/>
		</section>
	);
}
