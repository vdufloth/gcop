import { Link } from "@tanstack/react-router";
import { MessageCircle, Pencil, Trash2 } from "lucide-react";
import { formatDate } from "../core/domain/dates.ts";
import {
	dueText,
	FOLLOW_UP_STATUS_LABELS,
	type FollowUpStatus,
	isOpen,
} from "../core/domain/follow-up.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";

/** What the buttons of a listed follow-up do (see `useFollowUpDialogs`). */
export interface FollowUpActions {
	setStatus: (followUp: FollowUpView, status: FollowUpStatus) => void;
	edit: (followUp: FollowUpView) => void;
	remove: (followUp: FollowUpView) => void;
}

const STATUS_VARIANT: Record<FollowUpStatus, "outline" | "secondary" | "default"> = {
	unscheduled: "outline",
	scheduled: "secondary",
	attended: "default",
	dropped: "outline",
};

/** Status of a follow-up: Não agendado, Agendado, Compareceu or Desistiu. */
export function FollowUpStatusBadge({ status }: { status: FollowUpStatus }) {
	return (
		<Badge variant={STATUS_VARIANT[status]}>{FOLLOW_UP_STATUS_LABELS[status]}</Badge>
	);
}

/**
 * When a follow-up is due and how far that is: "Previsto para 20/03/2027 · em
 * 5 dias". Closed ones keep the date without the day count.
 */
export function dueLine(followUp: FollowUpView): string {
	if (followUp.dueDate === null) return "Sem data prevista";
	const planned = `Previsto para ${formatDate(followUp.dueDate)}`;
	if (followUp.daysRemaining === null) return planned;
	return `${planned} · ${dueText(followUp.daysRemaining)}`;
}

/**
 * Follow-ups with their patient, the appointment they came from, the due date
 * and the day count. With `actions`, each one gets the one-tap status buttons,
 * edit and delete; the WhatsApp link shows whenever the guardian has a phone.
 * `hidePatient` leaves the name out (the patient's own page).
 *
 * Example: `<FollowUpList clinic={clinic} followUps={board.overdue}
 * actions={dialogs} />`.
 */
export function FollowUpList({
	clinic,
	followUps,
	actions,
	hidePatient = false,
}: {
	clinic: string;
	followUps: FollowUpView[];
	actions?: FollowUpActions;
	hidePatient?: boolean;
}) {
	return (
		<ul className="divide-y rounded-lg border">
			{followUps.map((followUp) => (
				<li key={followUp.id} className="flex flex-col gap-2 px-4 py-3">
					<div className="flex items-start justify-between gap-2">
						<FollowUpText
							clinic={clinic}
							followUp={followUp}
							hidePatient={hidePatient}
						/>
						<span className="shrink-0">
							<FollowUpStatusBadge status={followUp.status} />
						</span>
					</div>
					<FollowUpButtons followUp={followUp} actions={actions} />
				</li>
			))}
		</ul>
	);
}

function FollowUpText({
	clinic,
	followUp,
	hidePatient,
}: {
	clinic: string;
	followUp: FollowUpView;
	hidePatient: boolean;
}) {
	const overdue = followUp.urgency === "overdue";
	return (
		<div className="flex min-w-0 flex-col gap-0.5">
			{hidePatient ? null : (
				<Link
					to="/$clinic/pacientes/$patientId"
					params={{ clinic, patientId: followUp.patientId }}
					preload={false}
					className="font-medium break-words underline-offset-4 hover:underline"
				>
					{followUp.patientName}
				</Link>
			)}
			<span
				className={
					overdue
						? "text-sm font-medium break-words text-destructive"
						: "text-sm break-words"
				}
			>
				{dueLine(followUp)}
			</span>
			<FollowUpOriginLine clinic={clinic} followUp={followUp} />
			{followUp.notes ? (
				<span className="text-sm break-words whitespace-pre-wrap">
					{followUp.notes}
				</span>
			) : null}
		</div>
	);
}

/** The appointment the follow-up came from: procedure, date (a link) and its notes. */
function FollowUpOriginLine({
	clinic,
	followUp,
}: {
	clinic: string;
	followUp: FollowUpView;
}) {
	const { origin, entryId } = followUp;
	if (!origin || !entryId) return null;
	return (
		<span className="text-sm break-words text-muted-foreground">
			<Link
				to="/$clinic/lancamentos/$entryId"
				params={{ clinic, entryId }}
				preload={false}
				className="underline underline-offset-4"
			>
				Atendimento de {formatDate(origin.date)}
			</Link>
			{origin.procedureName ? ` · ${origin.procedureName}` : null}
			{origin.notes ? ` · ${origin.notes}` : null}
		</span>
	);
}

/** The statuses one tap away from the current one. */
function quickStatuses(status: FollowUpStatus): FollowUpStatus[] {
	if (!isOpen(status)) return [];
	const closing: FollowUpStatus[] = ["attended", "dropped"];
	return status === "unscheduled" ? ["scheduled", ...closing] : closing;
}

function FollowUpButtons({
	followUp,
	actions,
}: {
	followUp: FollowUpView;
	actions: FollowUpActions | undefined;
}) {
	const label = `retorno de ${followUp.patientName}`;
	if (!actions && !followUp.whatsAppUrl) return null;
	return (
		<div className="flex flex-wrap items-center gap-2">
			{actions
				? quickStatuses(followUp.status).map((status) => (
						<Button
							key={status}
							size="sm"
							variant="outline"
							onClick={() => actions.setStatus(followUp, status)}
						>
							{FOLLOW_UP_STATUS_LABELS[status]}
						</Button>
					))
				: null}
			{followUp.whatsAppUrl ? (
				<Button size="sm" variant="outline" asChild>
					<a href={followUp.whatsAppUrl} target="_blank" rel="noopener noreferrer">
						<MessageCircle aria-hidden="true" />
						WhatsApp
					</a>
				</Button>
			) : null}
			{actions ? (
				<span className="ml-auto flex">
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Editar ${label}`}
						onClick={() => actions.edit(followUp)}
					>
						<Pencil aria-hidden="true" />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Excluir ${label}`}
						onClick={() => actions.remove(followUp)}
					>
						<Trash2 aria-hidden="true" />
					</Button>
				</span>
			) : null}
		</div>
	);
}
