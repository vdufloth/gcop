import {
	addMonths,
	daysBetween,
	formatDate,
	type IsoDate,
	lastDayOf,
	monthOf,
} from "./dates.ts";

export const FOLLOW_UP_STATUSES = [
	"unscheduled",
	"scheduled",
	"attended",
	"dropped",
] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export interface FollowUp {
	dueDate: IsoDate | null;
	status: FollowUpStatus;
}

/**
 * - done: attended or dropped
 * - undated: still open and without a due date
 * - overdue: still open and past the due date
 * - upcoming: still open and due within the alert window
 * - later: still open, due after the alert window
 */
export type FollowUpUrgency = "done" | "undated" | "overdue" | "upcoming" | "later";

/** Still waiting for the patient to come back. */
export const OPEN_FOLLOW_UP_STATUSES = [
	"unscheduled",
	"scheduled",
] as const satisfies readonly FollowUpStatus[];
/** Closed: the patient came, or gave up. */
export const DONE_FOLLOW_UP_STATUSES = [
	"attended",
	"dropped",
] as const satisfies readonly FollowUpStatus[];

export function isOpen(status: FollowUpStatus): boolean {
	return status === "unscheduled" || status === "scheduled";
}

/** A follow-up as far as its closing goes. */
export interface FollowUpClosing {
	status: FollowUpStatus;
	/** The day it got its closing status; null while open, and for those closed before the app kept it. */
	closedOn: IsoDate | null;
}

/**
 * The day to keep once the status becomes `status`: today when that closes the
 * follow-up or changes how it was closed, none when it is open (again). A
 * status that stays as it was keeps what is there: an old follow-up closed on
 * nobody knows which day does not get one for having its notes edited.
 *
 * Example: `closedOnAfter({ status: "scheduled", closedOn: null }, "attended",
 * "2027-03-15")` → `"2027-03-15"`.
 */
export function closedOnAfter(
	before: FollowUpClosing,
	status: FollowUpStatus,
	today: IsoDate,
): IsoDate | null {
	if (isOpen(status)) return null;
	return status === before.status ? before.closedOn : today;
}

/** Days until the due date; negative when overdue, null when closed or undated. */
export function daysRemaining(followUp: FollowUp, today: IsoDate): number | null {
	if (!isOpen(followUp.status) || followUp.dueDate === null) return null;
	return daysBetween(today, followUp.dueDate);
}

export function urgency(
	followUp: FollowUp,
	today: IsoDate,
	alertDays: number,
): FollowUpUrgency {
	if (!isOpen(followUp.status)) return "done";
	return openUrgency(followUp.dueDate, today, alertDays);
}

/**
 * The urgency of a follow-up known to be open, from its due date alone.
 *
 * Example: `openUrgency("2027-03-10", "2027-03-15", 15)` → `"overdue"`.
 */
export function openUrgency(
	dueDate: IsoDate | null,
	today: IsoDate,
	alertDays: number,
): Exclude<FollowUpUrgency, "done"> {
	if (dueDate === null) return "undated";
	const remaining = daysBetween(today, dueDate);
	if (remaining < 0) return "overdue";
	return remaining <= alertDays ? "upcoming" : "later";
}

export interface FollowUpPanel {
	overdue: number;
	unscheduled: number;
	scheduled: number;
	attended: number;
	dropped: number;
}

export function followUpPanel(
	followUps: Iterable<FollowUp>,
	today: IsoDate,
): FollowUpPanel {
	const panel: FollowUpPanel = {
		overdue: 0,
		unscheduled: 0,
		scheduled: 0,
		attended: 0,
		dropped: 0,
	};
	for (const followUp of followUps) {
		panel[followUp.status] += 1;
		const remaining = daysRemaining(followUp, today);
		if (remaining !== null && remaining < 0) panel.overdue += 1;
	}
	return panel;
}

/** The open follow-ups of a clinic, split by how soon they are due. */
export interface FollowUpGroups<Item extends FollowUp> {
	/** Most overdue first. */
	overdue: Item[];
	/** Soonest first. */
	upcoming: Item[];
	/** In the order given. */
	undated: Item[];
	/** Soonest first. */
	later: Item[];
}

/**
 * Splits open follow-ups into the tabs of the follow-up screen; closed ones are
 * left out. Dated groups come ordered by due date, ties in the order given.
 *
 * Example: `groupByUrgency(open, "2027-03-15", 15).overdue` → those due before 15/03.
 */
export function groupByUrgency<Item extends FollowUp>(
	followUps: Iterable<Item>,
	today: IsoDate,
	alertDays: number,
): FollowUpGroups<Item> {
	const groups: FollowUpGroups<Item> = {
		overdue: [],
		upcoming: [],
		undated: [],
		later: [],
	};
	for (const followUp of followUps) {
		const group = urgency(followUp, today, alertDays);
		if (group !== "done") groups[group].push(followUp);
	}
	const byDueDate = (a: Item, b: Item) =>
		(a.dueDate ?? "").localeCompare(b.dueDate ?? "");
	groups.overdue.sort(byDueDate);
	groups.upcoming.sort(byDueDate);
	groups.later.sort(byDueDate);
	return groups;
}

/** Usual gaps between visits, in months, offered as one-tap choices. */
export const NEXT_VISIT_MONTHS = [3, 4, 6] as const;
/** The gap a "next follow-up" starts with. */
export const DEFAULT_NEXT_VISIT_MONTHS = 6;

/**
 * The same day `months` later; a day the target month does not have lands on
 * its last day.
 *
 * Example: `dueDateAfter("2027-08-31", 6)` → `"2028-02-29"`.
 */
export function dueDateAfter(from: IsoDate, months: number): IsoDate {
	const month = addMonths(monthOf(from), months);
	const moved = `${month}-${from.slice(8)}`;
	const last = lastDayOf(month);
	return moved > last ? last : moved;
}

/** The status names the screens show. */
export const FOLLOW_UP_STATUS_LABELS: Record<FollowUpStatus, string> = {
	unscheduled: "Não agendado",
	scheduled: "Agendado",
	attended: "Compareceu",
	dropped: "Desistiu",
};

/**
 * How far the due date is, in words, from `daysRemaining`.
 *
 * Example: `dueText(-3)` → `"atrasado há 3 dias"`; `dueText(1)` → `"amanhã"`.
 */
export function dueText(remaining: number): string {
	if (remaining === 0) return "hoje";
	if (remaining === 1) return "amanhã";
	if (remaining === -1) return "atrasado há 1 dia";
	return remaining < 0 ? `atrasado há ${-remaining} dias` : `em ${remaining} dias`;
}

/**
 * When a follow-up is due and how far that is, or the day it was closed. One
 * closed before the app kept that day says only what it was planned for.
 *
 * Example: `"Previsto para 20/03/2027 · em 5 dias"`; attended on 15/03 →
 * `"Compareceu em 15/03/2027"`.
 */
export function dueLine(
	followUp: FollowUpClosing & { dueDate: IsoDate | null; daysRemaining: number | null },
): string {
	const { status, closedOn, dueDate } = followUp;
	if (!isOpen(status) && closedOn !== null) {
		return `${FOLLOW_UP_STATUS_LABELS[status]} em ${formatDate(closedOn)}`;
	}
	if (dueDate === null) return "Sem data prevista";
	const planned = `Previsto para ${formatDate(dueDate)}`;
	if (followUp.daysRemaining === null) return planned;
	return `${planned} · ${dueText(followUp.daysRemaining)}`;
}
