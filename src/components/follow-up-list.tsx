import { Link } from "@tanstack/react-router";
import { MessageCircle, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatDate } from "../core/domain/dates.ts";
import {
	dueText,
	FOLLOW_UP_STATUS_LABELS,
	type FollowUpStatus,
	isOpen,
} from "../core/domain/follow-up.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { FollowUpStatusBadge, InactiveBadge } from "./status-badge.tsx";
import { Button } from "./ui/button.tsx";

/** What the buttons of a listed follow-up do (see `useFollowUpDialogs`). */
export interface FollowUpActions {
	setStatus: (followUp: FollowUpView, status: FollowUpStatus) => void;
	edit: (followUp: FollowUpView) => void;
	remove: (followUp: FollowUpView) => void;
	/** Follow-ups with a one-tap change on its way: their quick buttons wait. */
	pendingIds: ReadonlySet<string>;
}

/**
 * When a follow-up is due and how far that is: "Previsto para 20/03/2027 · em
 * 5 dias" (`short`: "20/03/2027 · em 5 dias"). Closed ones keep the date
 * without the day count.
 */
export function dueLine(followUp: FollowUpView, short = false): string {
	if (followUp.dueDate === null) return "Sem data prevista";
	const date = formatDate(followUp.dueDate);
	const planned = short ? date : `Previsto para ${date}`;
	if (followUp.daysRemaining === null) return planned;
	return `${planned} · ${dueText(followUp.daysRemaining)}`;
}

/**
 * The colour of the due line, by urgency (the same in every theme,
 * styles.css): overdue in red, upcoming in amber, no date in grey, done in
 * green; "later" in the text colour. The words say it too: colour is never
 * the only sign.
 */
export const URGENCY_TEXT: Record<FollowUpView["urgency"], string> = {
	overdue: "font-medium text-urgency-overdue",
	upcoming: "font-medium text-urgency-upcoming",
	undated: "text-muted-foreground",
	done: "text-urgency-done",
	later: "",
};

/**
 * Follow-ups with their patient, the appointment they came from, the due date
 * and the day count. With `actions`, each one gets the one-tap status buttons,
 * edit and delete; the WhatsApp link shows whenever the guardian has a phone.
 * `hidePatient` leaves the name out (the patient's own page). Patients of the
 * same name are told apart by a second line (guardian or birth date), and an
 * inactive patient is marked.
 *
 * `compact` (the home screen) keeps two lines per follow-up: patient and
 * situation, then the due date and how far it is (no "Previsto para"), with
 * the WhatsApp link as an icon.
 *
 * Example: `<FollowUpList clinic={clinic} followUps={board.overdue}
 * actions={dialogs} />`.
 */
export function FollowUpList({
	clinic,
	followUps,
	actions,
	hidePatient = false,
	compact = false,
}: {
	clinic: string;
	followUps: FollowUpView[];
	actions?: FollowUpActions;
	hidePatient?: boolean;
	compact?: boolean;
}) {
	if (compact) return <CompactFollowUpList clinic={clinic} followUps={followUps} />;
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
	return (
		<div className="flex min-w-0 flex-col gap-0.5">
			{hidePatient ? null : (
				<span className="flex flex-wrap items-center gap-x-2">
					<Link
						to="/$clinic/pacientes/$patientId"
						params={{ clinic, patientId: followUp.patientId }}
						preload={false}
						className="min-w-0 font-medium wrap-anywhere underline-offset-4 hover:underline"
					>
						{followUp.patientName}
					</Link>
					<InactiveBadge active={followUp.patientActive} />
				</span>
			)}
			{hidePatient || !followUp.patientHint ? null : (
				<span className="text-sm break-words text-muted-foreground">
					{followUp.patientHint}
				</span>
			)}
			<span className={`text-sm break-words ${URGENCY_TEXT[followUp.urgency]}`}>
				{dueLine(followUp)}
			</span>
			<FollowUpOriginLine clinic={clinic} followUp={followUp} />
			{followUp.notes ? <FollowUpNotes notes={followUp.notes} /> : null}
		</div>
	);
}

/** Two lines per follow-up, for the home screen (see `FollowUpList`). */
function CompactFollowUpList({
	clinic,
	followUps,
}: {
	clinic: string;
	followUps: FollowUpView[];
}) {
	return (
		<ul className="divide-y rounded-lg border">
			{followUps.map((followUp) => (
				<li key={followUp.id} className="flex items-center gap-2 py-2 pr-2 pl-4">
					<div className="flex min-w-0 flex-1 flex-col">
						<span className="flex min-w-0 items-center gap-2">
							<Link
								to="/$clinic/pacientes/$patientId"
								params={{ clinic, patientId: followUp.patientId }}
								preload={false}
								className="min-w-0 truncate font-medium underline-offset-4 hover:underline"
							>
								{followUp.patientName}
							</Link>
							{followUp.patientHint ? (
								<span className="min-w-0 shrink truncate text-sm text-muted-foreground">
									{followUp.patientHint}
								</span>
							) : null}
							<span className="ml-auto shrink-0">
								<FollowUpStatusBadge status={followUp.status} />
							</span>
						</span>
						{/* Wraps rather than cut: how late it is must stay in sight. */}
						<span className={`text-sm ${URGENCY_TEXT[followUp.urgency]}`}>
							{dueLine(followUp, true)}
						</span>
					</div>
					{followUp.whatsAppUrl ? (
						<Button variant="ghost" size="icon" className="size-10 shrink-0" asChild>
							<a
								href={followUp.whatsAppUrl}
								target="_blank"
								rel="noopener noreferrer"
								aria-label={`WhatsApp do ${followUpLabel(followUp)}`}
							>
								<MessageCircle aria-hidden="true" />
							</a>
						</Button>
					) : null}
				</li>
			))}
		</ul>
	);
}

/** Notes longer than this many characters start folded. */
const LONG_NOTES = 160;

/** The notes, cut to three lines when long, with a button to see all of them. */
function FollowUpNotes({ notes }: { notes: string }) {
	const [expanded, setExpanded] = useState(false);
	const long = notes.length > LONG_NOTES || notes.split("\n").length > 3;
	return (
		<span className="flex flex-col items-start gap-0.5">
			<span
				className={`text-sm break-words whitespace-pre-wrap ${
					long && !expanded ? "line-clamp-3" : ""
				}`}
			>
				{notes}
			</span>
			{long ? (
				<button
					type="button"
					className="text-sm underline underline-offset-4"
					aria-expanded={expanded}
					onClick={() => setExpanded(!expanded)}
				>
					{expanded ? "Ver menos" : "Ver tudo"}
				</button>
			) : null}
		</span>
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
	const { origin, appointmentId } = followUp;
	if (!origin || !appointmentId) return null;
	return (
		<span className="text-sm break-words text-muted-foreground">
			<Link
				to="/$clinic/atendimentos/$appointmentId"
				params={{ clinic, appointmentId }}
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

/**
 * Whose follow-up a button acts on, for screen readers; the hint keeps two
 * patients of the same name apart.
 *
 * Example: `"retorno de Paciente Teste (Resp. Responsável Teste)"`.
 */
export function followUpLabel(
	followUp: Pick<FollowUpView, "patientName" | "patientHint">,
): string {
	const hint = followUp.patientHint ? ` (${followUp.patientHint})` : "";
	return `retorno de ${followUp.patientName}${hint}`;
}

function FollowUpButtons({
	followUp,
	actions,
}: {
	followUp: FollowUpView;
	actions: FollowUpActions | undefined;
}) {
	const label = followUpLabel(followUp);
	if (!actions && !followUp.whatsAppUrl) return null;
	const pending = actions?.pendingIds.has(followUp.id) ?? false;
	return (
		<div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
			{actions
				? quickStatuses(followUp.status).map((status) => (
						<Button
							key={status}
							variant="outline"
							className="h-10"
							disabled={pending}
							onClick={() => actions.setStatus(followUp, status)}
						>
							{FOLLOW_UP_STATUS_LABELS[status]}
						</Button>
					))
				: null}
			{pending ? (
				<span role="status" className="text-sm text-muted-foreground">
					Salvando…
				</span>
			) : null}
			{followUp.whatsAppUrl ? (
				<Button variant="outline" className="h-10" asChild>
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
						className="size-10"
						aria-label={`Editar ${label}`}
						onClick={() => actions.edit(followUp)}
					>
						<Pencil aria-hidden="true" />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						className="size-10"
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
