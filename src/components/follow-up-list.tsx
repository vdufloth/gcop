import { Link } from "@tanstack/react-router";
import { MessageCircle, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatDate } from "../core/domain/dates.ts";
import {
	dueLine,
	FOLLOW_UP_STATUS_LABELS,
	type FollowUpStatus,
	isOpen,
} from "../core/domain/follow-up.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { recordMark } from "../lib/keep-place.ts";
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

/** The colour of a follow-up's due line: green is for who came, not for who gave up. */
function dueLook({
	status,
	urgency,
}: Pick<FollowUpView, "status" | "urgency">): string {
	return status === "dropped" ? "text-muted-foreground" : URGENCY_TEXT[urgency];
}

/**
 * Follow-ups with their patient, the appointment they came from, the due date
 * and the day count. With `actions`, each one gets the one-tap status buttons,
 * edit and delete; the WhatsApp link shows whenever the guardian has a phone.
 * `hidePatient` leaves the name out (the patient's own page). Patients of the
 * same name are told apart by a second line (guardian or birth date), and an
 * inactive patient is marked.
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
				<li
					key={followUp.id}
					{...recordMark(followUp.id)}
					className="flex flex-col gap-2 px-4 py-3"
				>
					<div className="flex min-w-0 flex-col gap-0.5">
						<div className="flex items-start justify-between gap-2">
							<FollowUpTitle
								clinic={clinic}
								followUp={followUp}
								hidePatient={hidePatient}
								pending={actions?.pendingIds.has(followUp.id) ?? false}
							/>
							{actions ? <RecordButtons followUp={followUp} actions={actions} /> : null}
						</div>
						<FollowUpText
							clinic={clinic}
							followUp={followUp}
							hidePatient={hidePatient}
						/>
					</div>
					<FollowUpButtons followUp={followUp} actions={actions} />
				</li>
			))}
		</ul>
	);
}

/** Whose it is and its status; the badge goes under a long name on a phone. */
function FollowUpTitle({
	clinic,
	followUp,
	hidePatient,
	pending,
}: {
	clinic: string;
	followUp: FollowUpView;
	hidePatient: boolean;
	pending: boolean;
}) {
	return (
		<div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
			{hidePatient ? null : (
				<>
					<Link
						to="/$clinic/pacientes/$patientId"
						params={{ clinic, patientId: followUp.patientId }}
						preload={false}
						className="min-w-0 font-medium wrap-anywhere underline-offset-4 hover:underline"
					>
						{followUp.patientName}
					</Link>
					<InactiveBadge active={followUp.patientActive} />
				</>
			)}
			<FollowUpStatusBadge status={followUp.status} />
			{pending ? (
				<span role="status" className="text-sm text-muted-foreground">
					Salvando…
				</span>
			) : null}
		</div>
	);
}

/** Edit and delete, in the corner of the row: away from what is used every day. */
function RecordButtons({
	followUp,
	actions,
}: {
	followUp: FollowUpView;
	actions: FollowUpActions;
}) {
	const label = followUpLabel(followUp);
	return (
		// Taller than the line of the name: the margins keep the row as it was.
		<span className="-my-2 -mr-2 flex shrink-0">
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
	);
}

/** The lines under the title, each with the whole width of the row. */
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
		<>
			{hidePatient || !followUp.patientHint ? null : (
				<span className="text-sm break-words text-muted-foreground">
					{followUp.patientHint}
				</span>
			)}
			<span className={`text-sm break-words ${dueLook(followUp)}`}>
				{dueLine(followUp)}
			</span>
			<FollowUpOriginLine clinic={clinic} followUp={followUp} />
			{followUp.notes ? <FollowUpNotes notes={followUp.notes} /> : null}
		</>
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

/** One tap to a status; it waits, without losing the focus, while the row is saving. */
export function StatusButton({
	followUp,
	status,
	actions,
	label,
}: {
	followUp: FollowUpView;
	status: FollowUpStatus;
	actions: Pick<FollowUpActions, "setStatus" | "pendingIds">;
	/** The accessible name, where the row does not tell whose button it is. */
	label?: string;
}) {
	const pending = actions.pendingIds.has(followUp.id);
	return (
		<Button
			variant="outline"
			className="h-10 aria-disabled:opacity-50"
			// Not `disabled`: it would drop the focus, which is on it.
			aria-disabled={pending}
			aria-label={label}
			onClick={() => {
				if (!pending) actions.setStatus(followUp, status);
			}}
		>
			{FOLLOW_UP_STATUS_LABELS[status]}
		</Button>
	);
}

/** Two by two on a phone, where an odd one takes the whole line; in a row from `sm` on. */
const BUTTONS =
	"grid grid-cols-2 gap-2 sm:flex sm:flex-wrap max-sm:[&>:last-child:nth-child(odd)]:col-span-2";

function FollowUpButtons({
	followUp,
	actions,
}: {
	followUp: FollowUpView;
	actions: FollowUpActions | undefined;
}) {
	const statuses = actions ? quickStatuses(followUp.status) : [];
	if (statuses.length === 0 && !followUp.whatsAppUrl) return null;
	return (
		<div className={BUTTONS} aria-busy={actions?.pendingIds.has(followUp.id) ?? false}>
			{actions
				? statuses.map((status) => (
						<StatusButton
							key={status}
							followUp={followUp}
							status={status}
							actions={actions}
						/>
					))
				: null}
			{followUp.whatsAppUrl ? (
				<Button variant="outline" className="h-10" asChild>
					<a href={followUp.whatsAppUrl} target="_blank" rel="noopener noreferrer">
						<MessageCircle aria-hidden="true" />
						WhatsApp
					</a>
				</Button>
			) : null}
		</div>
	);
}
