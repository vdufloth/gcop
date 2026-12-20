import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "../../../components/empty-state.tsx";
import { EntryList, type EntryRow } from "../../../components/entry-list.tsx";
import {
	FormDialog,
	failureOf,
	type SubmitOutcome,
} from "../../../components/form-dialog.tsx";
import { FormField } from "../../../components/form-field.tsx";
import { LimitedInput, LimitedTextarea } from "../../../components/limited-field.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { InactiveBadge } from "../../../components/status-badge.tsx";
import { Button } from "../../../components/ui/button.tsx";
import { Switch } from "../../../components/ui/switch.tsx";
import { TEXT_LIMITS } from "../../../core/domain/text.ts";
import { clinicHead } from "../../../lib/page-title.ts";
import { getEntriesOf, getPayerEntries } from "../../../server/entries.functions.ts";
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
			getPayerEntries({ data: { clinicSlug, input: {} } }),
		]);
		return { payers, entries };
	},
	head: ({ match }) => clinicHead("Contratos", match),
	component: Payers,
});

type PayerRow = Awaited<ReturnType<typeof getPayers>>[number];
type LatestEntries = Awaited<ReturnType<typeof getPayerEntries>>[number];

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
		if (!result.ok) return failureOf(result);
		await router.invalidate();
		toast.success(current ? "Pagador salvo." : "Pagador cadastrado.");
		return "done";
	}

	async function toggle(payer: PayerRow, active: boolean) {
		const result = await togglePayer({
			data: { clinicSlug: clinic, input: { id: payer.id, active } },
		});
		if (!result.ok) return toast.error(result.message);
		await router.invalidate();
		toast.success(active ? "Pagador reativado." : "Pagador desativado.");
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
							latest={entries.find((row) => row.payerId === payer.id)}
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
					<LimitedInput
						id="payer-name"
						name="name"
						defaultValue={current?.name ?? ""}
						limit={TEXT_LIMITS.name}
						autoComplete="off"
						required
					/>
				</FormField>
				<FormField label="Observações" htmlFor="payer-notes">
					<LimitedTextarea
						id="payer-notes"
						name="notes"
						defaultValue={current?.notes ?? ""}
						limit={TEXT_LIMITS.text}
						rows={3}
					/>
				</FormField>
			</FormDialog>
		</section>
	);
}

/**
 * The entries of a payer's card: the latest ones as loaded, and all of them
 * once "ver todos" was asked.
 */
function usePayerEntries(
	clinic: string,
	payerId: string,
	latest: LatestEntries | undefined,
) {
	const [all, setAll] = useState<EntryRow[] | null>(null);
	const [loading, setLoading] = useState(false);

	async function showAll() {
		if (loading) return;
		setLoading(true);
		try {
			setAll(await getEntriesOf({ data: { clinicSlug: clinic, input: { payerId } } }));
		} catch {
			toast.error("Não foi possível carregar os lançamentos. Tente de novo.");
		} finally {
			setLoading(false);
		}
	}

	return {
		entries: all ?? latest?.entries ?? [],
		hasMore: all === null && (latest?.hasMore ?? false),
		loading,
		showAll,
	};
}

/** One payer with its latest contract entries and the shortcut to add another. */
function PayerCard({
	clinic,
	payer,
	latest,
	onEdit,
	onToggle,
}: {
	clinic: string;
	payer: PayerRow;
	latest: LatestEntries | undefined;
	onEdit: () => void;
	onToggle: (active: boolean) => void;
}) {
	const { entries, hasMore, loading, showAll } = usePayerEntries(
		clinic,
		payer.id,
		latest,
	);
	return (
		<li className="flex flex-col gap-3 rounded-lg border p-4">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					{/* The badge beside the heading, not in it: the heading is the payer's name. */}
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="min-w-0 font-medium wrap-anywhere">{payer.name}</h2>
						<InactiveBadge active={payer.active} />
					</div>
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
			<div className="flex flex-wrap gap-2">
				{payer.active ? (
					<Button size="sm" variant="outline" asChild>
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
				{hasMore ? (
					<Button size="sm" variant="ghost" disabled={loading} onClick={showAll}>
						{loading ? "Carregando…" : "Ver todos"}
					</Button>
				) : null}
			</div>
		</li>
	);
}
