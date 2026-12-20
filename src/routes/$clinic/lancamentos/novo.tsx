import { createFileRoute, isNotFound } from "@tanstack/react-router";
import { BackLink } from "../../../components/back-link.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import type { PickedPatient } from "../../../components/patient-picker.tsx";
import { useClinicOptions } from "../../../components/use-clinic.ts";
import type { EntryKind } from "../../../core/domain/entry.ts";
import { clinicHead } from "../../../lib/page-title.ts";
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

export const Route = createFileRoute("/$clinic/lancamentos/novo")({
	validateSearch,
	loaderDeps: ({ search }) => ({ patient: search.patient }),
	loader: ({ params, deps }) => preselectedPatient(params.clinic, deps.patient),
	head: ({ match }) => clinicHead("Novo lançamento", match.context),
	component: NewEntry,
});

function NewEntry() {
	const patient = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const search = Route.useSearch();
	const options = useClinicOptions();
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
