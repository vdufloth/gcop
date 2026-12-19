import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "../../../components/empty-state.tsx";
import { EntryList, type EntryRow } from "../../../components/entry-list.tsx";
import { FormDialog, type SubmitOutcome } from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Input } from "../../../components/ui/input.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { Textarea } from "../../../components/ui/textarea.tsx";
import { getEntriesOf } from "../../../server/entries.functions.ts";
import {
	addPayer,
	getPayers,
	savePayer,
	togglePayer,
} from "../../../server/payers.functions.ts";

export const Route = createFileRoute("/$clinic/contratos/")({
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const [payers, entries] = await Promise.all([
			getPayers({ data: { clinicSlug } }),
			getEntriesOf({ data: { clinicSlug, input: { kind: "contract" } } }),
		]);
		return { payers, entries };
	},
	component: Payers,
});

type PayerRow = Awaited<ReturnType<typeof getPayers>>[number];

function Payers() {
	const { payers, entries } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const router = useRouter();
	/** `"new"`, the payer being edited, or null when the dialog is closed. */
	const [editing, setEditing] = useState<PayerRow | "new" | null>(null);
	const current = editing === "new" ? null : editing;

	async function submit(form: FormData): Promise<SubmitOutcome> {
		const fields = {
			name: String(form.get("name") ?? ""),
			notes: String(form.get("notes") ?? ""),
		};
		const result = current
			? await savePayer({
					data: { clinicSlug: clinic, input: { id: current.id, ...fields } },
				})
			: await addPayer({ data: { clinicSlug: clinic, input: fields } });
		if (!result.ok) return { error: result.message };
		toast.success(current ? "Pagador salvo." : "Pagador cadastrado.");
		await router.invalidate();
		return "done";
	}

	async function toggle(payer: PayerRow, active: boolean) {
		const result = await togglePayer({
			data: { clinicSlug: clinic, input: { id: payer.id, active } },
		});
		if (result.ok) await router.invalidate();
		else toast.error(result.message);
	}

	return (
		<section>
			<PageHeader
				title="Contratos e outras receitas"
				description="Pagadores: quem contrata a clínica sem ser paciente (ex.: uma prefeitura)."
			>
				<Button size="sm" onClick={() => setEditing("new")}>
					<Plus aria-hidden="true" />
					Novo pagador
				</Button>
			</PageHeader>
			{payers.length === 0 ? (
				<EmptyState title="Nenhum pagador cadastrado." />
			) : (
				<ul className="flex flex-col gap-4">
					{payers.map((payer) => (
						<PayerCard
							key={payer.id}
							clinic={clinic}
							payer={payer}
							entries={entries.filter((entry) => entry.payerId === payer.id)}
							onEdit={() => setEditing(payer)}
							onToggle={(active) => toggle(payer, active)}
						/>
					))}
				</ul>
			)}
			<FormDialog
				open={editing !== null}
				onOpenChange={(open) => {
					if (!open) setEditing(null);
				}}
				title={current ? "Editar pagador" : "Novo pagador"}
				onSubmit={submit}
			>
				<FormField label="Nome" htmlFor="payer-name">
					<Input
						id="payer-name"
						name="name"
						defaultValue={current?.name ?? ""}
						maxLength={120}
						autoComplete="off"
						required
					/>
				</FormField>
				<FormField label="Observações" htmlFor="payer-notes">
					<Textarea
						id="payer-notes"
						name="notes"
						defaultValue={current?.notes ?? ""}
						maxLength={2000}
						rows={3}
					/>
				</FormField>
			</FormDialog>
		</section>
	);
}

/** One payer with its contract entries and the shortcut to add another. */
function PayerCard({
	clinic,
	payer,
	entries,
	onEdit,
	onToggle,
}: {
	clinic: string;
	payer: PayerRow;
	entries: EntryRow[];
	onEdit: () => void;
	onToggle: (active: boolean) => void;
}) {
	return (
		<li className="flex flex-col gap-3 rounded-lg border p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<h2 className="flex flex-wrap items-center gap-2 font-medium">
						{payer.name}
						<InactiveBadge active={payer.active} />
					</h2>
					{payer.notes ? (
						<p className="mt-1 text-sm break-words text-muted-foreground">
							{payer.notes}
						</p>
					) : null}
				</div>
				<div className="flex shrink-0 items-center gap-1">
					<Switch
						checked={payer.active}
						onCheckedChange={onToggle}
						aria-label={`${payer.name}: ativo`}
					/>
					<Button
						variant="ghost"
						size="icon"
						onClick={onEdit}
						aria-label={`Editar ${payer.name}`}
					>
						<Pencil aria-hidden="true" />
					</Button>
				</div>
			</div>
			{entries.length === 0 ? (
				<p className="text-sm text-muted-foreground">Nenhum lançamento.</p>
			) : (
				<EntryList clinic={clinic} entries={entries} hideWho />
			)}
			{payer.active ? (
				<Button size="sm" variant="outline" className="self-start" asChild>
					<Link
						to="/$clinic/lancamentos/novo"
						params={{ clinic }}
						search={{ kind: "contract", payer: payer.id }}
					>
						<Plus aria-hidden="true" />
						Novo lançamento
					</Link>
				</Button>
			) : null}
		</li>
	);
}
