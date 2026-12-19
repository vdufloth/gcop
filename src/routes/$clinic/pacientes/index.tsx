import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "../../../components/empty-state.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { PatientDialog } from "../../../components/patient-dialog.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { formatPhone } from "../../../core/domain/phone.ts";
import { findPatients } from "../../../server/patients.functions.ts";

export const Route = createFileRoute("/$clinic/pacientes/")({
	validateSearch: (search: Record<string, unknown>): { q?: string } =>
		typeof search.q === "string" && search.q.trim() !== ""
			? { q: search.q.slice(0, 120) }
			: {},
	loaderDeps: ({ search }) => ({ q: search.q ?? "" }),
	loader: ({ params, deps }) =>
		findPatients({ data: { clinicSlug: params.clinic, input: { query: deps.q } } }),
	component: Patients,
});

function Patients() {
	const { patients, hasMore } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const { q } = Route.useSearch();
	const navigate = useNavigate();
	const [creating, setCreating] = useState(false);

	async function search(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
		await navigate({
			to: "/$clinic/pacientes",
			params: { clinic },
			search: query ? { q: query } : {},
			replace: true,
		});
	}

	return (
		<section>
			<PageHeader title="Pacientes">
				<Button size="sm" onClick={() => setCreating(true)}>
					<Plus aria-hidden="true" />
					Novo paciente
				</Button>
			</PageHeader>
			{/* biome-ignore lint/a11y/useSemanticElements: <search> lacks support in older browsers */}
			<form role="search" className="mb-4 flex gap-2" onSubmit={search}>
				<Input
					key={q ?? ""}
					name="q"
					type="search"
					defaultValue={q ?? ""}
					placeholder="Buscar por nome"
					aria-label="Buscar paciente por nome"
					maxLength={120}
					autoComplete="off"
				/>
				<Button type="submit" variant="outline">
					<Search aria-hidden="true" />
					Buscar
				</Button>
			</form>
			{patients.length === 0 ? (
				<EmptyState
					title={q ? "Nenhum paciente encontrado." : "Nenhum paciente cadastrado."}
				>
					{q ? "Confira o nome ou cadastre um novo paciente." : null}
				</EmptyState>
			) : (
				<ul className="divide-y rounded-lg border">
					{patients.map((patient) => (
						<li key={patient.id}>
							<Link
								to="/$clinic/pacientes/$patientId"
								params={{ clinic, patientId: patient.id }}
								className="flex min-h-14 flex-col justify-center gap-0.5 px-4 py-2 hover:bg-accent"
							>
								<span className="flex items-center gap-2 font-medium">
									{patient.name}
									<InactiveBadge active={patient.active} />
								</span>
								{patient.guardianName || patient.guardianPhone ? (
									<span className="text-sm text-muted-foreground">
										{[
											patient.guardianName,
											patient.guardianPhone && formatPhone(patient.guardianPhone),
										]
											.filter(Boolean)
											.join(" · ")}
									</span>
								) : null}
							</Link>
						</li>
					))}
				</ul>
			)}
			{hasMore ? (
				<p className="mt-3 text-sm text-muted-foreground">
					Mostrando os primeiros {patients.length} pacientes. Busque pelo nome para
					encontrar os demais.
				</p>
			) : null}
			<PatientDialog
				clinic={clinic}
				open={creating}
				onOpenChange={setCreating}
				onSaved={async (patientId) => {
					toast.success("Paciente cadastrado.");
					await navigate({
						to: "/$clinic/pacientes/$patientId",
						params: { clinic, patientId },
					});
				}}
			/>
		</section>
	);
}
