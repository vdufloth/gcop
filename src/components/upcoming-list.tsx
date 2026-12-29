import { Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import type { IsoDate } from "../core/domain/dates.ts";
import {
	dayWord,
	haveHomonym,
	type NamedRow,
	type UpcomingVisit,
} from "../core/domain/home.ts";
import type { FollowUpView } from "../core/use-cases/follow-ups.ts";
import { recordMark } from "../lib/keep-place.ts";
import {
	type FollowUpActions,
	followUpLabel,
	StatusButton,
} from "./follow-up-list.tsx";
import { shortMonth } from "./month-labels.ts";
import { FollowUpStatusBadge, InactiveBadge } from "./status-badge.tsx";
import { Button } from "./ui/button.tsx";

const ROW =
	"flex min-h-14 min-w-0 flex-1 items-center gap-3 py-1.5 outline-offset-[-2px] hover:bg-accent/50";

/** The text and, beside it, the status or the partner; under it where it is narrow. */
const BODY = "flex min-w-0 flex-1 items-center gap-x-3 gap-y-1";
const STACKED = "max-sm:flex-col max-sm:items-start";
const STACKED_NARROW = "max-[22.5rem]:flex-col max-[22.5rem]:items-start";
const SIDE = "flex shrink-0 flex-col items-end gap-1";
const SIDE_STACKED = "max-sm:max-w-full max-sm:flex-row max-sm:items-center";
const SIDE_STACKED_NARROW =
	"max-[22.5rem]:max-w-full max-[22.5rem]:flex-row max-[22.5rem]:items-center";

/**
 * On a phone, homonyms on the home: the name and the hint take the whole line,
 * and the status goes beside the day, under them. Below 22.5rem there is no
 * room beside it: the row stacks like every other (`STACKED_NARROW`).
 */
const APART = {
	body: "min-[22.5rem]:max-md:grid min-[22.5rem]:max-md:grid-cols-[minmax(0,1fr)_auto] min-[22.5rem]:max-md:gap-y-0",
	text: "min-[22.5rem]:max-md:contents",
	line: "min-[22.5rem]:max-md:col-span-2",
};

/**
 * Who comes in the next days, one row each: the day, the patient and whether
 * it is a follow-up (with its status) or an appointment (with its procedure
 * and partner). The row leads to the patient's page or to the appointment.
 *
 * On the home the list sits inside a card (`HOME_ROWS`). `detailed` (the
 * "Próximos atendimentos" screen) frames it, shows every row and adds what
 * tells homonyms apart and the WhatsApp link; the home tells them apart only
 * when two of its rows are of different patients of the same name. A deactivated patient is marked.
 * `attendance` puts "Compareceu" on the follow-ups it lists.
 *
 * Example: `<UpcomingList clinic={clinic} visits={visits} today={today} detailed />`.
 */
export function UpcomingList({
	clinic,
	visits,
	today,
	detailed = false,
	attendance,
}: {
	clinic: string;
	visits: UpcomingVisit[];
	today: IsoDate;
	detailed?: boolean;
	attendance?: {
		followUps: FollowUpView[];
		actions: Pick<FollowUpActions, "setStatus" | "pendingIds">;
	};
}) {
	const hintLooks = homeHintLooks(
		visits.map(({ patientId, patientName }) => ({ id: patientId, name: patientName })),
	);
	const isApart = (index: number) => !detailed && hintLooks[index] === "";
	const awaited = new Map(attendance?.followUps.map((each) => [each.id, each]));
	return (
		<ul className={detailed ? "divide-y rounded-lg border" : HOME_ROWS}>
			{visits.map((visit, index) => (
				<li key={visit.id} {...recordMark(visit.id)} className="flex flex-wrap">
					<VisitLink clinic={clinic} visit={visit} wide={!detailed}>
						<DayTile date={visit.date} isToday={visit.date === today} />
						<span
							className={`${BODY} ${detailed ? STACKED : STACKED_NARROW} ${isApart(index) ? APART.body : ""}`}
						>
							<VisitText
								visit={visit}
								today={today}
								detailed={detailed}
								hintLook={detailed ? "" : hintLooks[index]}
							/>
							<span
								className={`${SIDE} ${detailed ? SIDE_STACKED : SIDE_STACKED_NARROW}`}
							>
								<VisitSide visit={visit} detailed={detailed} />
								<InactiveBadge active={visit.patientActive} />
							</span>
						</span>
					</VisitLink>
					{detailed ? <WhatsAppLink visit={visit} /> : null}
					{attendance ? (
						<AttendedButton
							followUp={awaited.get(visit.id)}
							actions={attendance.actions}
						/>
					) : null}
				</li>
			))}
		</ul>
	);
}

/**
 * The rows of a list inside a card of the home; a phone shows the first three
 * (on screen only: paper is as narrow as one and has them all).
 * One height for both lists, so their dividers line up side by side.
 */
export const HOME_ROWS =
	"md:divide-y md:border-t md:[&>li]:min-h-16.5 not-print:max-md:[&>li:nth-child(n+4)]:hidden";
/** The three of `HOME_ROWS`. */
const PHONE_ROWS = 3;

/**
 * For each row of a list of the home, the classes of the line that tells its
 * homonyms apart, or undefined for no such line: only rows seen together
 * count, and a phone shows fewer of them.
 *
 * Example: with an "Ana" first and another patient "ana" fourth →
 * `["not-print:max-md:hidden", undefined, undefined, "not-print:max-md:hidden"]`.
 */
export function homeHintLooks(rows: readonly NamedRow[]): (string | undefined)[] {
	const onPhone = haveHomonym(rows.slice(0, PHONE_ROWS));
	return haveHomonym(rows).map((hasHomonym, index) => {
		if (!hasHomonym) return undefined;
		return onPhone[index] ? "" : "not-print:max-md:hidden";
	});
}

/** The lines of a row of the home, close enough for a third one to fit its height. */
export const HOME_LINE = "truncate leading-tight";

function VisitLink({
	clinic,
	visit,
	wide,
	children,
}: {
	clinic: string;
	visit: UpcomingVisit;
	/** On the home: the sides of its cards, and room for a third line in the row. */
	wide: boolean;
	children: ReactNode;
}) {
	const className = `${ROW} px-4 ${wide ? "md:py-1 xl:px-6" : ""}`;
	if (visit.of === "appointment") {
		return (
			<Link
				to="/$clinic/atendimentos/$appointmentId"
				params={{ clinic, appointmentId: visit.id }}
				preload={false}
				className={className}
			>
				{children}
			</Link>
		);
	}
	return (
		<Link
			to="/$clinic/pacientes/$patientId"
			params={{ clinic, patientId: visit.patientId }}
			preload={false}
			className={className}
		>
			{children}
		</Link>
	);
}

/** The day and the month in a small square, in the theme's colour when it is today. */
function DayTile({ date, isToday }: { date: IsoDate; isToday: boolean }) {
	const colors = isToday
		? "bg-primary text-primary-foreground"
		: "bg-accent text-accent-foreground";
	return (
		<span
			className={`flex size-12 shrink-0 flex-col items-center justify-center rounded-lg leading-tight ${colors}`}
		>
			<span className="font-heading text-lg leading-none font-bold tabular-nums">
				{date.slice(8)}
			</span>{" "}
			<span className="text-xs font-semibold">
				{shortMonth(date.slice(0, 7)).toLowerCase()}
			</span>
		</span>
	);
}

function VisitText({
	visit,
	today,
	detailed,
	hintLook,
}: {
	visit: UpcomingVisit;
	today: IsoDate;
	detailed: boolean;
	/** The classes of the line with the hint; undefined leaves it out. */
	hintLook: string | undefined;
}) {
	const what =
		visit.of === "followUp" ? "Retorno" : (visit.procedureName ?? "Atendimento");
	const hint = hintLook === undefined ? null : visit.patientHint;
	const look = detailed ? "" : `${HOME_LINE} ${hintLook ?? ""}`;
	const apart = !detailed && hintLook === "" ? APART : null;
	return (
		<span className={`flex max-w-full min-w-0 flex-1 flex-col ${apart?.text ?? ""}`}>
			<span
				className={`font-bold ${detailed ? "break-words" : HOME_LINE} ${apart?.line ?? ""}`}
			>
				{visit.patientName}
			</span>
			{hint ? (
				<span className={`text-sm text-muted-foreground ${look} ${apart?.line ?? ""}`}>
					{hint}
				</span>
			) : null}
			<span className={`text-sm text-muted-foreground ${detailed ? "" : HOME_LINE}`}>
				{`${dayWord(visit.date, today)} · ${what}`}
			</span>
		</span>
	);
}

/** The status of a follow-up; the partner of an appointment, when it has one. */
function VisitSide({ visit, detailed }: { visit: UpcomingVisit; detailed: boolean }) {
	// Whole where it has a line of its own, cut only beside the name.
	const width = detailed
		? "max-sm:wrap-anywhere sm:max-w-60 sm:truncate"
		: "max-w-32 truncate max-[22.5rem]:max-w-full";
	if (visit.of === "followUp") return <FollowUpStatusBadge status={visit.status} />;
	return visit.partnerName ? (
		<span className={`text-sm text-muted-foreground ${width}`}>
			{visit.partnerName}
		</span>
	) : null;
}

function WhatsAppLink({ visit }: { visit: UpcomingVisit }) {
	if (visit.whatsAppUrl === null) return null;
	const what = visit.of === "followUp" ? "retorno" : "atendimento";
	const hint = visit.patientHint ? ` (${visit.patientHint})` : "";
	return (
		<Button
			variant="ghost"
			size="icon"
			className="mr-2 size-11 shrink-0 self-center"
			asChild
		>
			<a
				href={visit.whatsAppUrl}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={`WhatsApp do ${what} de ${visit.patientName}${hint}`}
			>
				<MessageCircle aria-hidden="true" />
			</a>
		</Button>
	);
}

/** Beside the row, or under its text on a phone, level with it. */
function AttendedButton({
	followUp,
	actions,
}: {
	followUp: FollowUpView | undefined;
	actions: Pick<FollowUpActions, "setStatus" | "pendingIds">;
}) {
	if (!followUp) return null;
	return (
		<span className="mr-4 flex shrink-0 items-center max-sm:mr-0 max-sm:basis-full max-sm:pb-3 max-sm:pl-19">
			<StatusButton
				followUp={followUp}
				status="attended"
				actions={actions}
				label={`Compareceu: ${followUpLabel(followUp)}`}
			/>
		</span>
	);
}
