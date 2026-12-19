import { daysBetween, type IsoDate } from "./dates.ts";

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

export function isOpen(status: FollowUpStatus): boolean {
	return status === "unscheduled" || status === "scheduled";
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
	const remaining = daysRemaining(followUp, today);
	if (remaining === null) return "undated";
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
