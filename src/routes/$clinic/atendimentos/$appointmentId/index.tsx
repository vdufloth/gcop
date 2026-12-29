import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowDown, CalendarPlus, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { overpaidNote } from "../../../../components/appointment-list.tsx";
import { BackLink } from "../../../../components/back-link.tsx";
import { ClinicNotFound } from "../../../../components/clinic-not-found.tsx";
import { ConfirmDialog, NoticeDialog } from "../../../../components/confirm-dialog.tsx";
import { EmptyState } from "../../../../components/empty-state.tsx";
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
import { goToSection, Section } from "../../../../components/section.tsx";
import { StatCards } from "../../../../components/stat-cards.tsx";
import { SettlementBadge } from "../../../../components/status-badge.tsx";
import { Badge } from "../../../../components/ui/badge.tsx";
import { Button } from "../../../../components/ui/button.tsx";
import { useLeaveSaved } from "../../../../components/use-leave-form.ts";
import { formatDate, monthOf } from "../../../../core/domain/dates.ts";
import { invoiceTotals } from "../../../../core/domain/invoice.ts";
import { type Cents, formatBRL, formatPercent } from "../../../../core/domain/money.ts";
import { counted } from "../../../../core/domain/text.ts";
import type { InvoiceListItem } from "../../../../core/ports/index.ts";
import type { AppointmentView } from "../../../../core/use-cases/appointments.ts";
import { recordMark } from "../../../../lib/keep-place.ts";
import { clinicHead } from "../../../../lib/page-title.ts";
import { toast } from "../../../../lib/toasts.ts";
import {
	getAppointmentDetail,
	removeAppointment,
} from "../../../../server/appointments.functions.ts";
import { getClinicalSideOf } from "../../../../server/clinical-notes.functions.ts";
import { AppointmentNote } from "./-clinical-note.tsx";

export const Route = createFileRoute("/$clinic/atendimentos/$appointmentId/")({
	// The appointment with its receipts and follow-ups, and its clinical side.
	loader: async ({ params }) => {
		const { clinic: clinicSlug, appointmentId } = params;
		const [detail, clinical] = await Promise.all([
			getAppointmentDetail({ data: { clinicSlug, input: { id: appointmentId } } }),
			getClinicalSideOf({ data: { clinicSlug, input: { appointmentId } } }),
		]);
		return { ...detail, clinical };
	},
	head: ({ match }) => clinicHead("Atendimento", match),
	component: AppointmentDetail,
	notFoundComponent: ClinicNotFound,
});

function AppointmentDetail() {
	const { appointment, forecast, receipts, invoices, missingInvoiceCents, ...rest } =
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
					search={listSearchOf(appointment)}
				>
					Atendimentos
				</BackLink>
				<PageHeader
					title={appointment.patientName}
					description={`Atendimento · ${formatDate(appointment.date)}`}
				>
					<SettlementBadge status={appointment.settlement.status} />
					{missingInvoiceCents > 0 ? <PendingInvoiceBadge /> : null}
				</PageHeader>
				<HealthAlerts
					warnings={clinical.warnings}
					clinic={clinic}
					patientId={appointment.patientId}
				/>
				<AppointmentActions
					clinic={clinic}
					appointment={appointment}
					blockers={{
						receipts: receipts.length,
						invoices: invoices.length,
						followUps: followUps.length,
						note: clinical.note,
					}}
					onReceive={() => receiptDialogs.add(receiptTargetOf(appointment))}
					onPlanFollowUp={() => followUpDialogs.add(followUpTargetOf(appointment))}
				/>
			</div>
			<AppointmentNote
				clinic={clinic}
				appointmentId={appointment.id}
				patientId={appointment.patientId}
				date={appointment.date}
				note={clinical.note}
			/>
			<StatCards
				cards={[
					{ label: "Valor", valueCents: appointment.amountCents },
					{ label: "Recebido", valueCents: appointment.settlement.receivedCents },
					{
						label: "Em aberto",
						valueCents: appointment.settlement.openCents,
						note: overpaidNote(appointment.settlement.overpaidCents),
					},
				]}
			/>
			<AppointmentData clinic={clinic} appointment={appointment} />
			<h2 className="font-medium">Previsto</h2>
			<ForecastSummary
				forecast={forecast}
				hasInvoice={appointment.hasInvoice}
				taxRateBps={appointment.taxRateBps}
				commissionRateBps={appointment.commissionRateBps}
			/>
			<Section title="Recebimentos">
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
			</Section>
			<AppointmentInvoices
				clinic={clinic}
				appointment={appointment}
				invoices={invoices}
				missingCents={missingInvoiceCents}
			/>
			<Section title="Retornos">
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
			</Section>
			{receiptDialogs.dialogs}
			{followUpDialogs.dialogs}
		</section>
	);
}

/** Where "NF a emitir" leads. */
const INVOICES_ID = "notas-fiscais";

/** "NF a emitir" beside the status: the invoices are far down on a phone. */
function PendingInvoiceBadge() {
	return (
		<Badge
			variant="outline"
			// The badge keeps its size; the area that takes the tap is a finger's.
			className="relative overflow-visible after:absolute after:-inset-x-1 after:-inset-y-3"
			asChild
		>
			<a
				href={`#${INVOICES_ID}`}
				onClick={(event) => {
					event.preventDefault();
					goToSection(INVOICES_ID);
				}}
			>
				NF a emitir
				<ArrowDown aria-hidden="true" />
			</a>
		</Badge>
	);
}

/**
 * The appointment's invoices and what is still to be issued; nothing at all for an
 * appointment without invoice.
 */
function AppointmentInvoices({
	clinic,
	appointment,
	invoices,
	missingCents,
}: {
	clinic: string;
	appointment: AppointmentView;
	invoices: InvoiceListItem[];
	missingCents: Cents;
}) {
	const dialogs = useInvoiceDialogs(clinic);
	if (!appointment.hasInvoice && invoices.length === 0) return dialogs.dialogs;
	const target = {
		source: { of: "appointment" as const, appointmentId: appointment.id },
		who: appointment.patientName,
		missingCents,
	};
	const excess = invoiceTotals(invoices).invoicedCents - appointment.amountCents;
	return (
		<Section
			title="Notas fiscais"
			id={INVOICES_ID}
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
			{appointment.hasInvoice ? (
				<div className="flex flex-wrap gap-2">
					{missingCents > 0 ? (
						<Button
							size="sm"
							{...recordMark(appointment.id)}
							// Not `disabled`: it would drop the focus, which is on it.
							aria-disabled={dialogs.issuing}
							className="aria-disabled:opacity-50"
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

/** The list opens on the appointment's month when coming back. */
function listSearchOf(appointment: AppointmentView): { month: string } {
	return { month: monthOf(appointment.date) };
}

/** The appointment as the origin of a new follow-up. */
function followUpTargetOf(appointment: AppointmentView): FollowUpTarget {
	return {
		patientId: appointment.patientId,
		patientName: appointment.patientName,
		appointment: {
			id: appointment.id,
			date: appointment.date,
			procedureName: appointment.procedureName,
		},
	};
}

/** What keeps an appointment from being deleted. */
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
 * Why the appointment cannot be deleted, or null when it can.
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

function AppointmentActions({
	clinic,
	appointment,
	blockers,
	onReceive,
	onPlanFollowUp,
}: {
	clinic: string;
	appointment: AppointmentView;
	blockers: DeleteBlockers;
	onReceive: () => void;
	onPlanFollowUp: () => void;
}) {
	return (
		// One line on a phone, for what comes below to be closer: the first button
		// keeps its words, the others only their icons.
		<div className="flex gap-2 sm:flex-wrap">
			<Button
				size="sm"
				onClick={onReceive}
				className="max-sm:h-auto max-sm:min-w-0 max-sm:flex-1 max-sm:leading-tight max-sm:whitespace-normal"
			>
				<Plus aria-hidden="true" />
				Registrar recebimento
			</Button>
			<Button size="sm" variant="outline" className="max-sm:w-11" asChild>
				<Link
					to="/$clinic/atendimentos/$appointmentId/editar"
					params={{ clinic, appointmentId: appointment.id }}
					preload={false}
				>
					<Pencil aria-hidden="true" />
					<span className="max-sm:sr-only">Editar</span>
				</Link>
			</Button>
			<Button
				size="sm"
				variant="outline"
				className="max-sm:w-11"
				onClick={onPlanFollowUp}
			>
				<CalendarPlus aria-hidden="true" />
				<span className="max-sm:sr-only">Agendar retorno</span>
			</Button>
			<DeleteAppointmentButton
				clinic={clinic}
				appointment={appointment}
				blockers={blockers}
			/>
		</div>
	);
}

/** "Excluir": asks to confirm, or says up front why the appointment cannot be deleted. */
function DeleteAppointmentButton({
	clinic,
	appointment,
	blockers,
}: {
	clinic: string;
	appointment: AppointmentView;
	blockers: DeleteBlockers;
}) {
	const leaveDeleted = useLeaveSaved();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const blocked = deleteBlockedBecause(blockers);

	async function remove(): Promise<SubmitOutcome> {
		const result = await removeAppointment({
			data: { clinicSlug: clinic, input: { id: appointment.id } },
		});
		if (!result.ok) return failureOf(result);
		await leaveDeleted(
			{
				to: "/$clinic/atendimentos",
				params: { clinic },
				search: listSearchOf(appointment),
			},
			// A note typed and not saved went with the appointment: nothing left to ask.
			{ ignoreBlocker: true },
		);
		// After leaving: reloading this page first would answer "not found".
		await router.invalidate();
		toast.success("Atendimento excluído.");
		return "done";
	}

	return (
		<>
			<Button
				size="sm"
				variant="outline"
				className="max-sm:w-11"
				onClick={() => setOpen(true)}
			>
				<Trash2 aria-hidden="true" />
				<span className="max-sm:sr-only">Excluir</span>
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
					destructive
					description={`${appointment.patientName}, ${formatDate(appointment.date)}, ${formatBRL(appointment.amountCents)}. A exclusão não pode ser desfeita.`}
					confirmLabel="Excluir"
					pendingLabel="Excluindo…"
					onConfirm={remove}
				/>
			)}
		</>
	);
}

function AppointmentData({
	clinic,
	appointment,
}: {
	clinic: string;
	appointment: AppointmentView;
}) {
	const fields: { label: string; value: ReactNode }[] = [
		{
			label: "Paciente",
			value: <PatientLink clinic={clinic} appointment={appointment} />,
		},
		{ label: "Procedimento", value: appointment.procedureName },
		{ label: "Parceiro", value: appointment.partnerName },
		{
			label: "Nota fiscal",
			value: appointment.hasInvoice
				? `Sim (${formatPercent(appointment.taxRateBps)})`
				: "Não",
		},
		{ label: "Material a repassar", value: formatBRL(appointment.materialCents) },
		{ label: "Observações", value: appointment.notes },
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

function PatientLink({
	clinic,
	appointment,
}: {
	clinic: string;
	appointment: AppointmentView;
}) {
	return (
		<Link
			to="/$clinic/pacientes/$patientId"
			params={{ clinic, patientId: appointment.patientId }}
			className="underline underline-offset-4"
		>
			{appointment.patientName}
		</Link>
	);
}
