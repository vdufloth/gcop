import { Link } from "@tanstack/react-router";
import { MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import type { IsoDate } from "../core/domain/dates.ts";
import { dayWord, type UpcomingVisit } from "../core/domain/home.ts";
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
 * Who comes in the next days, one row each: the day, the patient and whether
 * it is a follow-up (with its status) or an appointment (with its procedure
 * and partner). The row leads to the patient's page or to the appointment.
 *
 * On the home the list sits inside a card (`HOME_ROWS`). `detailed` (the
 * "Próximos atendimentos" screen) frames it, shows every row and adds what
 * tells homonyms apart and the WhatsApp link. A deactivated patient is marked.
 *
 * Example: `<UpcomingList clinic={clinic} visits={visits} today={today} detailed />`.
 */
export function UpcomingList({
	clinic,
	visits,
	today,
	detailed = false,
}: {
	clinic: string;
	visits: UpcomingVisit[];
	today: IsoDate;
	detailed?: boolean;
}) {
	return (
		<ul className={detailed ? "divide-y rounded-lg border" : HOME_ROWS}>
			{visits.map((visit) => (
				<li key={visit.id} className="flex">
					<VisitLink clinic={clinic} visit={visit} wide={!detailed}>
						<DayTile date={visit.date} isToday={visit.date === today} />
						<span className={`${BODY} ${detailed ? STACKED : STACKED_NARROW}`}>
							<VisitText visit={visit} today={today} detailed={detailed} />
							<span
								className={`${SIDE} ${detailed ? SIDE_STACKED : SIDE_STACKED_NARROW}`}
							>
								<VisitSide visit={visit} detailed={detailed} />
								<InactiveBadge active={visit.patientActive} />
							</span>
						</span>
					</VisitLink>
					{detailed ? <WhatsAppLink visit={visit} /> : null}
				</li>
			))}
		</ul>
	);
}

/**
 * The rows of a list inside a card of the home; a phone shows the first three.
 * One height for both lists, so their dividers line up side by side.
 */
export const HOME_ROWS =
	"md:divide-y md:border-t md:[&>li]:min-h-16.5 max-md:[&>li:nth-child(n+4)]:hidden";

function VisitLink({
	clinic,
	visit,
	wide,
	children,
}: {
	clinic: string;
	visit: UpcomingVisit;
	/** With the sides of the home's cards, wider from `xl` on. */
	wide: boolean;
	children: ReactNode;
}) {
	const className = `${ROW} px-4 ${wide ? "xl:px-6" : ""}`;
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
}: {
	visit: UpcomingVisit;
	today: IsoDate;
	detailed: boolean;
}) {
	const what =
		visit.of === "followUp" ? "Retorno" : (visit.procedureName ?? "Atendimento");
	const hint = detailed ? visit.patientHint : null;
	return (
		<span className="flex max-w-full min-w-0 flex-1 flex-col">
			<span className={`font-bold ${detailed ? "break-words" : "truncate"}`}>
				{visit.patientName}
			</span>
			<span className={`text-sm text-muted-foreground ${detailed ? "" : "truncate"}`}>
				{`${dayWord(visit.date, today)} · ${what}`}
			</span>
			{hint ? <span className="text-sm text-muted-foreground">{hint}</span> : null}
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
