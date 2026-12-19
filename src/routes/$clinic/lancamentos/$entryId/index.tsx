import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { CalendarPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { ConfirmDialog } from "../../../../components/confirm-dialog.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { entryWho } from "../../../../components/entry-list.tsx";
import { ForecastSummary } from "../../../../components/forecast-summary.tsx";
import type { SubmitOutcome } from "../../../../components/form-dialog.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import {
	ReceiptDialog,
	receiptTargetOf,
} from "../../../../components/receipt-dialog.tsx";
import {
	DeleteReceiptDialog,
	ReceiptList,
	type ReceiptRow,
} from "../../../../components/receipt-list.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { SettlementBadge } from "../../../../components/status-badge.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { formatDate, monthOf } from "../../../../core/domain/dates.ts";
import { formatHours } from "../../../../core/domain/duration.ts";
import { formatBRL, formatPercent } from "../../../../core/domain/money.ts";
import type { EntryView } from "../../../../core/use-cases/entries.ts";
import { getEntryDetail, removeEntry } from "../../../../server/entries.functions.ts";
import { getReceiptOptions } from "../../../../server/receipts.functions.ts";
import { ENTRY_KIND_LABELS } from "../-entry-kinds.ts";

export const Route = createFileRoute("/$clinic/lancamentos/$entryId/")({
	loader: async ({ params }) => {
		const clinicSlug = params.clinic;
		const [detail, receiptOptions] = await Promise.all([
			getEntryDetail({ data: { clinicSlug, input: { id: params.entryId } } }),
			getReceiptOptions({ data: { clinicSlug } }),
		]);
		return { ...detail, receiptOptions };
	},
	component: EntryDetail,
	notFoundComponent: RecordNotFound,
});

function RecordNotFound() {
	const { clinic } = Route.useParams();
	return <ClinicNotFound clinic={clinic} />;
}

/** Which dialog is open: a new receipt, one being edited, or none. */
type ReceiptEditing = "new" | ReceiptRow | null;

function EntryDetail() {
	const { entry, forecast, receipts, receiptOptions } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const router = useRouter();
	const [editing, setEditing] = useState<ReceiptEditing>(null);
	const [deletingReceipt, setDeletingReceipt] = useState<ReceiptRow | null>(null);
	const editedReceipt = editing === "new" ? null : editing;
	const target = receiptTargetOf(entry);

	return (
		<section className="flex flex-col gap-4">
			<div>
				<BackLink
					to="/$clinic/lancamentos"
					params={{ clinic }}
					search={listSearchOf(entry)}
				>
					Lançamentos
				</BackLink>
				<PageHeader
					title={entryWho(entry)}
					description={`${ENTRY_KIND_LABELS[entry.kind]} · ${formatDate(entry.date)}`}
				>
					<SettlementBadge status={entry.settlement.status} />
				</PageHeader>
				<EntryActions
					clinic={clinic}
					entry={entry}
					onReceive={() => setEditing("new")}
				/>
			</div>
			<StatCards
				cards={[
					{ label: "Valor", valueCents: entry.amountCents },
					{ label: "Recebido", valueCents: entry.settlement.receivedCents },
					{ label: "Em aberto", valueCents: entry.settlement.openCents },
				]}
			/>
			<EntryData clinic={clinic} entry={entry} />
			<h2 className="font-medium">Previsto</h2>
			<ForecastSummary
				forecast={forecast}
				hasInvoice={entry.hasInvoice}
				taxRateBps={entry.taxRateBps}
				commissionRateBps={entry.commissionRateBps}
			/>
			<h2 className="font-medium">Recebimentos</h2>
			{receipts.length === 0 ? (
				<EmptyState title="Nenhum recebimento registrado." />
			) : (
				<ReceiptList
					clinic={clinic}
					receipts={receipts}
					onEdit={setEditing}
					onDelete={setDeletingReceipt}
				/>
			)}
			{editing ? (
				<ReceiptDialog
					clinic={clinic}
					options={receiptOptions}
					entry={{
						...target,
						// Editing: the receipt's own amount goes back into the balance.
						balanceCents: target.balanceCents + (editedReceipt?.amountCents ?? 0),
					}}
					receipt={editedReceipt ?? undefined}
					onClose={() => setEditing(null)}
					onSaved={async () => {
						toast.success(
							editedReceipt ? "Recebimento salvo." : "Recebimento registrado.",
						);
						await router.invalidate();
					}}
				/>
			) : null}
			<DeleteReceiptDialog
				clinic={clinic}
				receipt={deletingReceipt}
				onClose={() => setDeletingReceipt(null)}
				onDeleted={() => router.invalidate()}
			/>
		</section>
	);
}

/** The list opens on the entry's month when coming back. */
function listSearchOf(entry: EntryView): { month: string } {
	return { month: monthOf(entry.date) };
}

function EntryActions({
	clinic,
	entry,
	onReceive,
}: {
	clinic: string;
	entry: EntryView;
	onReceive: () => void;
}) {
	const navigate = useNavigate();
	const [deleting, setDeleting] = useState(false);

	async function remove(): Promise<SubmitOutcome> {
		const result = await removeEntry({
			data: { clinicSlug: clinic, input: { id: entry.id } },
		});
		if (!result.ok) return { error: result.message };
		toast.success("Lançamento excluído.");
		await navigate({
			to: "/$clinic/lancamentos",
			params: { clinic },
			search: listSearchOf(entry),
		});
		return "done";
	}

	return (
		<div className="flex flex-wrap gap-2">
			<Button size="sm" onClick={onReceive}>
				<Plus aria-hidden="true" />
				Registrar recebimento
			</Button>
			<Button size="sm" variant="outline" asChild>
				<Link
					to="/$clinic/lancamentos/$entryId/editar"
					params={{ clinic, entryId: entry.id }}
				>
					<Pencil aria-hidden="true" />
					Editar
				</Link>
			</Button>
			{/* Phase 5 (retornos) wires this button; until then it is a placeholder. */}
			{entry.kind === "appointment" ? (
				<Button size="sm" variant="outline" disabled title="Disponível em breve">
					<CalendarPlus aria-hidden="true" />
					Agendar retorno (em breve)
				</Button>
			) : null}
			<Button size="sm" variant="outline" onClick={() => setDeleting(true)}>
				<Trash2 aria-hidden="true" />
				Excluir
			</Button>
			<ConfirmDialog
				open={deleting}
				onOpenChange={setDeleting}
				title="Excluir lançamento?"
				description="Só é possível excluir um lançamento sem recebimentos e sem retornos. A exclusão não pode ser desfeita."
				confirmLabel="Excluir"
				onConfirm={remove}
			/>
		</div>
	);
}

function EntryData({ clinic, entry }: { clinic: string; entry: EntryView }) {
	const fields: { label: string; value: ReactNode }[] =
		entry.kind === "appointment"
			? [
					{ label: "Paciente", value: <PatientLink clinic={clinic} entry={entry} /> },
					{ label: "Procedimento", value: entry.procedureName },
				]
			: [
					{ label: "Pagador", value: entry.payerName },
					{ label: "Descrição", value: entry.description },
					{
						label: "Horas",
						value:
							entry.durationMinutes === null
								? null
								: formatHours(entry.durationMinutes),
					},
				];
	fields.push(
		{ label: "Parceiro", value: entry.partnerName },
		{
			label: "Nota fiscal",
			value: entry.hasInvoice ? `Sim (${formatPercent(entry.taxRateBps)})` : "Não",
		},
		{ label: "Material a repassar", value: formatBRL(entry.materialCents) },
		{ label: "Observações", value: entry.notes },
	);
	return (
		<dl className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
			{fields.map((field) => (
				<div key={field.label} className="min-w-0">
					<dt className="text-sm text-muted-foreground">{field.label}</dt>
					<dd className="mt-0.5 break-words whitespace-pre-wrap">
						{field.value ?? "—"}
					</dd>
				</div>
			))}
		</dl>
	);
}

function PatientLink({ clinic, entry }: { clinic: string; entry: EntryView }) {
	if (!entry.patientId) return null;
	return (
		<Link
			to="/$clinic/pacientes/$patientId"
			params={{ clinic, patientId: entry.patientId }}
			className="underline underline-offset-4"
		>
			{entry.patientName}
		</Link>
	);
}
