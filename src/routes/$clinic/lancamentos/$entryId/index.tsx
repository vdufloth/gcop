import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { CalendarPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { ConfirmDialog, NoticeDialog } from "../../../../components/confirm-dialog.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { entryWho, overpaidNote } from "../../../../components/entry-list.tsx";
import { ForecastSummary } from "../../../../components/forecast-summary.tsx";
import { failureOf, type SubmitOutcome } from "../../../../components/form-dialog.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { useReceiptDialogs } from "../../../../components/receipt-dialogs.tsx";
import { ReceiptList } from "../../../../components/receipt-list.tsx";
import { receiptTargetOf } from "../../../../components/receipt-target.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { SettlementBadge } from "../../../../components/status-badge.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { formatDate, monthOf } from "../../../../core/domain/dates.ts";
import { formatHours } from "../../../../core/domain/duration.ts";
import { formatBRL, formatPercent } from "../../../../core/domain/money.ts";
import type { EntryView } from "../../../../core/use-cases/entries.ts";
import { getEntryDetail, removeEntry } from "../../../../server/entries.functions.ts";
import { ENTRY_KIND_LABELS } from "../-entry-kinds.ts";

export const Route = createFileRoute("/$clinic/lancamentos/$entryId/")({
	loader: ({ params }) =>
		getEntryDetail({
			data: { clinicSlug: params.clinic, input: { id: params.entryId } },
		}),
	component: EntryDetail,
	notFoundComponent: ClinicNotFound,
});

function EntryDetail() {
	const { entry, forecast, receipts, followUpCount } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const receiptDialogs = useReceiptDialogs(clinic);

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
					blockers={{ receipts: receipts.length, followUps: followUpCount }}
					onReceive={() => receiptDialogs.add(receiptTargetOf(entry))}
				/>
			</div>
			<StatCards
				cards={[
					{ label: "Valor", valueCents: entry.amountCents },
					{ label: "Recebido", valueCents: entry.settlement.receivedCents },
					{
						label: "Em aberto",
						valueCents: entry.settlement.openCents,
						note: overpaidNote(entry.settlement.overpaidCents),
					},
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
					onEdit={receiptDialogs.edit}
					onDelete={receiptDialogs.remove}
				/>
			)}
			{receiptDialogs.dialogs}
		</section>
	);
}

/** The list opens on the entry's month when coming back. */
function listSearchOf(entry: EntryView): { month: string } {
	return { month: monthOf(entry.date) };
}

/** What keeps an entry from being deleted. */
interface DeleteBlockers {
	receipts: number;
	followUps: number;
}

/**
 * Why the entry cannot be deleted, or null when it can.
 *
 * Example: `{ receipts: 2, followUps: 0 }` → "Ele tem 2 recebimento(s). Exclua-os
 * antes, ou edite o lançamento."
 */
function deleteBlockedBecause(blockers: DeleteBlockers): string | null {
	const links = [
		blockers.receipts > 0 ? `${blockers.receipts} recebimento(s)` : null,
		blockers.followUps > 0 ? `${blockers.followUps} retorno(s)` : null,
	].filter(Boolean);
	if (links.length === 0) return null;
	return `Ele tem ${links.join(" e ")}. Exclua-os antes, ou edite o lançamento.`;
}

function EntryActions({
	clinic,
	entry,
	blockers,
	onReceive,
}: {
	clinic: string;
	entry: EntryView;
	blockers: DeleteBlockers;
	onReceive: () => void;
}) {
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
					preload={false}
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
			<DeleteEntryButton clinic={clinic} entry={entry} blockers={blockers} />
		</div>
	);
}

/** "Excluir": asks to confirm, or says up front why the entry cannot be deleted. */
function DeleteEntryButton({
	clinic,
	entry,
	blockers,
}: {
	clinic: string;
	entry: EntryView;
	blockers: DeleteBlockers;
}) {
	const navigate = useNavigate();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const blocked = deleteBlockedBecause(blockers);

	async function remove(): Promise<SubmitOutcome> {
		const result = await removeEntry({
			data: { clinicSlug: clinic, input: { id: entry.id } },
		});
		if (!result.ok) return failureOf(result);
		toast.success("Lançamento excluído.");
		await navigate({
			to: "/$clinic/lancamentos",
			params: { clinic },
			search: listSearchOf(entry),
		});
		// After leaving: reloading this page first would answer "not found".
		await router.invalidate();
		return "done";
	}

	return (
		<>
			<Button size="sm" variant="outline" onClick={() => setOpen(true)}>
				<Trash2 aria-hidden="true" />
				Excluir
			</Button>
			{blocked ? (
				<NoticeDialog
					open={open}
					onOpenChange={setOpen}
					title="Este lançamento não pode ser excluído"
					description={blocked}
				/>
			) : (
				<ConfirmDialog
					open={open}
					onOpenChange={setOpen}
					title="Excluir lançamento?"
					description="A exclusão não pode ser desfeita."
					confirmLabel="Excluir"
					pendingLabel="Excluindo…"
					onConfirm={remove}
				/>
			)}
		</>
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
