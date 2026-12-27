import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { CalendarPlus, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { ConfirmDialog, NoticeDialog } from "../../../../components/confirm-dialog.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
import { overpaidNote } from "../../../../components/entry-list.tsx";
import type { FollowUpTarget } from "../../../../components/follow-up-dialog.tsx";
import { useFollowUpDialogs } from "../../../../components/follow-up-dialogs.tsx";
import { FollowUpList } from "../../../../components/follow-up-list.tsx";
import { ForecastSummary } from "../../../../components/forecast-summary.tsx";
import { failureOf, type SubmitOutcome } from "../../../../components/form-dialog.tsx";
import { HealthAlerts } from "../../../../components/health-alerts.tsx";
import { useInvoiceDialogs } from "../../../../components/invoice-dialogs.tsx";
import { InvoiceList } from "../../../../components/invoice-list.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { useReceiptDialogs } from "../../../../components/receipt-dialogs.tsx";
import { ReceiptList } from "../../../../components/receipt-list.tsx";
import { receiptTargetOf } from "../../../../components/receipt-target.tsx";
import { Section } from "../../../../components/section.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { SettlementBadge } from "../../../../components/status-badge.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { formatDate, monthOf } from "../../../../core/domain/dates.ts";
import { invoiceTotals } from "../../../../core/domain/invoice.ts";
import { type Cents, formatBRL, formatPercent } from "../../../../core/domain/money.ts";
import { counted } from "../../../../core/domain/text.ts";
import type { InvoiceListItem } from "../../../../core/ports/index.ts";
import type { EntryView } from "../../../../core/use-cases/entries.ts";
import { clinicHead } from "../../../../lib/page-title.ts";
import { getClinicalSideOf } from "../../../../server/clinical-notes.functions.ts";
import { getEntryDetail, removeEntry } from "../../../../server/entries.functions.ts";
import { EntryNote } from "./-clinical-note.tsx";

export const Route = createFileRoute("/$clinic/atendimentos/$entryId/")({
	// The entry with its receipts and follow-ups, and its clinical side.
	loader: async ({ params }) => {
		const { clinic: clinicSlug, entryId } = params;
		const [detail, clinical] = await Promise.all([
			getEntryDetail({ data: { clinicSlug, input: { id: entryId } } }),
			getClinicalSideOf({ data: { clinicSlug, input: { entryId } } }),
		]);
		return { ...detail, clinical };
	},
	head: ({ match }) => clinicHead("Atendimento", match),
	component: EntryDetail,
	notFoundComponent: ClinicNotFound,
});

function EntryDetail() {
	const { entry, forecast, receipts, invoices, missingInvoiceCents, ...rest } =
		Route.useLoaderData();
	const { followUps, clinical } = rest;
	const { clinic } = Route.useParams();
	const receiptDialogs = useReceiptDialogs(clinic);
	const followUpDialogs = useFollowUpDialogs(clinic);

	return (
		<section className="flex flex-col gap-4">
			<div>
				<BackLink
					to="/$clinic/atendimentos"
					params={{ clinic }}
					search={listSearchOf(entry)}
				>
					Atendimentos
				</BackLink>
				<PageHeader
					title={entry.patientName}
					description={`Atendimento · ${formatDate(entry.date)}`}
				>
					<SettlementBadge status={entry.settlement.status} />
				</PageHeader>
				<HealthAlerts warnings={clinical.warnings} />
				<EntryActions
					clinic={clinic}
					entry={entry}
					blockers={{
						receipts: receipts.length,
						invoices: invoices.length,
						followUps: followUps.length,
						note: clinical.note,
					}}
					onReceive={() => receiptDialogs.add(receiptTargetOf(entry))}
					onPlanFollowUp={() => followUpDialogs.add(followUpTargetOf(entry))}
				/>
			</div>
			<EntryNote
				clinic={clinic}
				entryId={entry.id}
				patientId={entry.patientId}
				date={entry.date}
				note={clinical.note}
			/>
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
			<EntryInvoices
				clinic={clinic}
				entry={entry}
				invoices={invoices}
				missingCents={missingInvoiceCents}
			/>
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
			{receiptDialogs.dialogs}
			{followUpDialogs.dialogs}
		</section>
	);
}

/**
 * The entry's invoices and what is still to be issued; nothing at all for an
 * entry without invoice.
 */
function EntryInvoices({
	clinic,
	entry,
	invoices,
	missingCents,
}: {
	clinic: string;
	entry: EntryView;
	invoices: InvoiceListItem[];
	missingCents: Cents;
}) {
	const dialogs = useInvoiceDialogs(clinic);
	if (!entry.hasInvoice && invoices.length === 0) return dialogs.dialogs;
	const target = {
		source: { of: "entry" as const, entryId: entry.id },
		who: entry.patientName,
		missingCents,
	};
	const excess = invoiceTotals(invoices).invoicedCents - entry.amountCents;
	return (
		<Section
			title="Notas fiscais"
			note={
				missingCents > 0
					? `Falta emitir ${formatBRL(missingCents)}.`
					: excess > 0
						? `As notas passam em ${formatBRL(excess)} do valor do atendimento.`
						: undefined
			}
		>
			{invoices.length === 0 ? (
				<EmptyState title="Nenhuma nota registrada." />
			) : (
				<InvoiceList clinic={clinic} invoices={invoices} actions={dialogs} />
			)}
			{entry.hasInvoice ? (
				<div className="flex flex-wrap gap-2">
					{missingCents > 0 ? (
						<Button
							size="sm"
							disabled={dialogs.issuing}
							onClick={() => void dialogs.issueToday(target)}
						>
							<Check aria-hidden="true" />
							Emitida hoje
						</Button>
					) : null}
					<Button size="sm" variant="outline" onClick={() => dialogs.add(target)}>
						<Plus aria-hidden="true" />
						Registrar nota
					</Button>
				</div>
			) : null}
			{dialogs.dialogs}
		</Section>
	);
}

/** The list opens on the entry's month when coming back. */
function listSearchOf(entry: EntryView): { month: string } {
	return { month: monthOf(entry.date) };
}

/** The entry as the origin of a new follow-up. */
function followUpTargetOf(entry: EntryView): FollowUpTarget {
	return {
		patientId: entry.patientId,
		patientName: entry.patientName,
		entry: { id: entry.id, date: entry.date, procedureName: entry.procedureName },
	};
}

/** What keeps an entry from being deleted. */
interface DeleteBlockers {
	receipts: number;
	invoices: number;
	followUps: number;
	/** A clinical note is part of the patient's record: it stays. */
	note: { editable: boolean } | null;
}

/** "a", "a e b", "a, b e c". */
function joined(items: string[]): string {
	const last = items[items.length - 1] ?? "";
	const before = items.slice(0, -1).join(", ");
	return before ? `${before} e ${last}` : last;
}

/**
 * Why the entry cannot be deleted, or null when it can.
 *
 * Example: `{ receipts: 2, invoices: 0, followUps: 0, note: null }` → "Ele tem 2 recebimentos. Exclua-os
 * antes, ou edite o atendimento."
 */
function deleteBlockedBecause(blockers: DeleteBlockers): string | null {
	if (blockers.note?.editable) {
		return "Ele tem uma anotação clínica escrita hoje. Exclua a anotação antes de excluir o atendimento.";
	}
	if (blockers.note) {
		return "Ele tem uma anotação clínica, que faz parte do histórico do paciente. Edite o atendimento.";
	}
	const links = [
		blockers.receipts > 0
			? counted(blockers.receipts, "recebimento", "recebimentos")
			: null,
		blockers.invoices > 0
			? counted(blockers.invoices, "nota fiscal", "notas fiscais")
			: null,
		blockers.followUps > 0 ? counted(blockers.followUps, "retorno", "retornos") : null,
	].filter((link) => link !== null);
	if (links.length === 0) return null;
	const only = links.length === 1 && blockers.invoices > 0 ? "a" : "o";
	const total = blockers.receipts + blockers.invoices + blockers.followUps;
	const first = `Exclua-${only}${total === 1 ? "" : "s"}`;
	return `Ele tem ${joined(links)}. ${first} antes, ou edite o atendimento.`;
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
	onPlanFollowUp: () => void;
}) {
	return (
		<div className="flex flex-wrap gap-2">
			<Button size="sm" onClick={onReceive}>
				<Plus aria-hidden="true" />
				Registrar recebimento
			</Button>
			<Button size="sm" variant="outline" asChild>
				<Link
					to="/$clinic/atendimentos/$entryId/editar"
					params={{ clinic, entryId: entry.id }}
					preload={false}
				>
					<Pencil aria-hidden="true" />
					Editar
				</Link>
			</Button>
			<Button size="sm" variant="outline" onClick={onPlanFollowUp}>
				<CalendarPlus aria-hidden="true" />
				Agendar retorno
			</Button>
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
			to: "/$clinic/atendimentos",
			params: { clinic },
			search: listSearchOf(entry),
			// A note typed and not saved went with the entry: nothing left to ask.
			ignoreBlocker: true,
		});
		// After leaving: reloading this page first would answer "not found".
		await router.invalidate();
		toast.success("Atendimento excluído.");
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
					title="Este atendimento não pode ser excluído"
					description={blocked}
				/>
			) : (
				<ConfirmDialog
					open={open}
					onOpenChange={setOpen}
					title="Excluir atendimento?"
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
	const fields: { label: string; value: ReactNode }[] = [
		{ label: "Paciente", value: <PatientLink clinic={clinic} entry={entry} /> },
		{ label: "Procedimento", value: entry.procedureName },
		{ label: "Parceiro", value: entry.partnerName },
		{
			label: "Nota fiscal",
			value: entry.hasInvoice ? `Sim (${formatPercent(entry.taxRateBps)})` : "Não",
		},
		{ label: "Material a repassar", value: formatBRL(entry.materialCents) },
		{ label: "Observações", value: entry.notes },
	];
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
