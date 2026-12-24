import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { CalendarPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { ConfirmDialog, NoticeDialog } from "../../../../components/confirm-dialog.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { entryWho, overpaidNote } from "../../../../components/entry-list.tsx";
import type { FollowUpTarget } from "../../../../components/follow-up-dialog.tsx";
import { useFollowUpDialogs } from "../../../../components/follow-up-dialogs.tsx";
import { FollowUpList } from "../../../../components/follow-up-list.tsx";
import { ForecastSummary } from "../../../../components/forecast-summary.tsx";
import { failureOf, type SubmitOutcome } from "../../../../components/form-dialog.tsx";
import { HealthAlerts } from "../../../../components/health-alerts.tsx";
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
import { counted } from "../../../../core/domain/text.ts";
import type { EntryView } from "../../../../core/use-cases/entries.ts";
import { clinicHead } from "../../../../lib/page-title.ts";
import { getClinicalSideOf } from "../../../../server/clinical-notes.functions.ts";
import { getEntryDetail, removeEntry } from "../../../../server/entries.functions.ts";
import { ENTRY_KIND_LABELS } from "../-entry-kinds.ts";
import { EntryNote } from "./-clinical-note.tsx";

export const Route = createFileRoute("/$clinic/lancamentos/$entryId/")({
	// The entry with its receipts and follow-ups, and its clinical side.
	loader: async ({ params }) => {
		const { clinic: clinicSlug, entryId } = params;
		const [detail, clinical] = await Promise.all([
			getEntryDetail({ data: { clinicSlug, input: { id: entryId } } }),
			getClinicalSideOf({ data: { clinicSlug, input: { entryId } } }),
		]);
		return { ...detail, clinical };
	},
	head: ({ match }) => clinicHead("Lançamento", match),
	component: EntryDetail,
	notFoundComponent: ClinicNotFound,
});

function EntryDetail() {
	const { entry, forecast, receipts, followUps, clinical } = Route.useLoaderData();
	const { clinic } = Route.useParams();
	const receiptDialogs = useReceiptDialogs(clinic);
	const followUpDialogs = useFollowUpDialogs(clinic);
	const planFollowUp = entry.patientId
		? () => followUpDialogs.add(followUpTargetOf(entry))
		: undefined;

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
				{clinical ? <HealthAlerts warnings={clinical.warnings} /> : null}
				<EntryActions
					clinic={clinic}
					entry={entry}
					blockers={{
						receipts: receipts.length,
						followUps: followUps.length,
						note: clinical?.note ?? null,
					}}
					onReceive={() => receiptDialogs.add(receiptTargetOf(entry))}
					onPlanFollowUp={planFollowUp}
				/>
			</div>
			{clinical ? (
				<EntryNote
					clinic={clinic}
					entryId={entry.id}
					patientId={entry.patientId}
					date={entry.date}
					note={clinical.note}
				/>
			) : null}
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
			{entry.kind === "appointment" ? (
				<>
					<h2 className="font-medium">Retornos</h2>
					{followUps.length === 0 ? (
						<EmptyState title="Nenhum retorno a partir deste atendimento." />
					) : (
						<FollowUpList
							clinic={clinic}
							followUps={followUps}
							actions={followUpDialogs}
							hidePatient
						/>
					)}
				</>
			) : null}
			{receiptDialogs.dialogs}
			{followUpDialogs.dialogs}
		</section>
	);
}

/** The list opens on the entry's month when coming back. */
function listSearchOf(entry: EntryView): { month: string } {
	return { month: monthOf(entry.date) };
}

/** The entry as the origin of a new follow-up; only appointments have a patient. */
function followUpTargetOf(entry: EntryView): FollowUpTarget {
	return {
		patientId: entry.patientId ?? "",
		patientName: entry.patientName ?? "",
		entry: { id: entry.id, date: entry.date, procedureName: entry.procedureName },
	};
}

/** What keeps an entry from being deleted. */
interface DeleteBlockers {
	receipts: number;
	followUps: number;
	/** A clinical note is part of the patient's record: it stays. */
	note: { editable: boolean } | null;
}

/**
 * Why the entry cannot be deleted, or null when it can.
 *
 * Example: `{ receipts: 2, followUps: 0, note: null }` → "Ele tem 2 recebimentos. Exclua-os
 * antes, ou edite o lançamento."
 */
function deleteBlockedBecause(blockers: DeleteBlockers): string | null {
	if (blockers.note?.editable) {
		return "Ele tem uma anotação clínica escrita hoje. Exclua a anotação antes de excluir o lançamento.";
	}
	if (blockers.note) {
		return "Ele tem uma anotação clínica, que faz parte do histórico do paciente. Edite o lançamento.";
	}
	const links = [
		blockers.receipts > 0
			? counted(blockers.receipts, "recebimento", "recebimentos")
			: null,
		blockers.followUps > 0 ? counted(blockers.followUps, "retorno", "retornos") : null,
	].filter(Boolean);
	if (links.length === 0) return null;
	const first = blockers.receipts + blockers.followUps === 1 ? "Exclua-o" : "Exclua-os";
	return `Ele tem ${links.join(" e ")}. ${first} antes, ou edite o lançamento.`;
}

function EntryActions({
	clinic,
	entry,
	blockers,
	onReceive,
	onPlanFollowUp,
}: {
	clinic: string;
	entry: EntryView;
	blockers: DeleteBlockers;
	onReceive: () => void;
	/** Absent for contracts: only appointments have follow-ups. */
	onPlanFollowUp: (() => void) | undefined;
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
			{onPlanFollowUp ? (
				<Button size="sm" variant="outline" onClick={onPlanFollowUp}>
					<CalendarPlus aria-hidden="true" />
					Agendar retorno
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
		await navigate({
			to: "/$clinic/lancamentos",
			params: { clinic },
			search: listSearchOf(entry),
			// A note typed and not saved went with the entry: nothing left to ask.
			ignoreBlocker: true,
		});
		// After leaving: reloading this page first would answer "not found".
		await router.invalidate();
		toast.success("Lançamento excluído.");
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
