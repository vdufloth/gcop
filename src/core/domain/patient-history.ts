import type { IsoDate } from "./dates.ts";

/** What the patient's history can be narrowed to. */
export type HistoryKind = "note" | "form" | "teeth" | "appointment" | "followUp";

/** What each source needs to have to go on the timeline. */
interface Sources<Note, Form, Teeth, Appointment, FollowUp> {
	notes: readonly Note[];
	forms: readonly Form[];
	/** What was marked on the teeth, one item for each day. */
	teeth: readonly Teeth[];
	appointments: readonly Appointment[];
	followUps: readonly FollowUp[];
	/** What is dated after it did not happen yet. */
	today: IsoDate;
}

export type HistoryItem<Note, Form, Teeth, Appointment, FollowUp> = {
	/** Null for what never had a date (a follow-up closed without one). */
	date: IsoDate | null;
	/** More than one for a note about an appointment. */
	kinds: readonly HistoryKind[];
} & (
	| { of: "note"; note: Note }
	| { of: "form"; form: Form }
	| { of: "teeth"; teeth: Teeth }
	| { of: "appointment"; appointment: Appointment }
	| { of: "followUp"; followUp: FollowUp }
);

/**
 * What happened with a patient, the newest first: notes, completed health
 * forms, tooth marks, appointments and follow-ups already closed. An appointment with a
 * note shows once, as the note. What is still to come is not history; a
 * follow-up sits on the day it was closed or, when nobody kept it, on the day it
 * was planned for (today at the latest).
 *
 * Example: `patientHistory({ notes, forms, teeth, appointments, followUps, today })`.
 */
export function patientHistory<
	Note extends { date: IsoDate; appointment: { id: string } | null },
	Form extends { date: IsoDate; status: string },
	Teeth extends { date: IsoDate },
	Appointment extends { id: string; date: IsoDate },
	FollowUp extends {
		dueDate: IsoDate | null;
		closedOn: IsoDate | null;
		status: string;
	},
>({
	notes,
	forms,
	teeth,
	appointments,
	followUps,
	today,
}: Sources<Note, Form, Teeth, Appointment, FollowUp>): HistoryItem<
	Note,
	Form,
	Teeth,
	Appointment,
	FollowUp
>[] {
	const noted = new Set(notes.map((note) => note.appointment?.id));
	const items: HistoryItem<Note, Form, Teeth, Appointment, FollowUp>[] = [
		// The latest written first, for those of the same day.
		...[...notes].reverse().map((note) => ({
			of: "note" as const,
			date: note.date,
			kinds: note.appointment
				? (["note", "appointment"] as const)
				: (["note"] as const),
			note,
		})),
		...forms
			.filter((form) => form.status === "completed")
			.map((form) => ({
				of: "form" as const,
				date: form.date,
				kinds: ["form"] as const,
				form,
			})),
		...teeth.map((ofDay) => ({
			of: "teeth" as const,
			date: ofDay.date,
			kinds: ["teeth"] as const,
			teeth: ofDay,
		})),
		...appointments
			.filter((appointment) => appointment.date <= today && !noted.has(appointment.id))
			.map((appointment) => ({
				of: "appointment" as const,
				date: appointment.date,
				kinds: ["appointment"] as const,
				appointment,
			})),
		...followUps
			.filter(({ status }) => status === "attended" || status === "dropped")
			.map((followUp) => ({
				of: "followUp" as const,
				date: followUp.closedOn ?? followUp.dueDate,
				kinds: ["followUp"] as const,
				followUp,
			})),
	];
	// Stable: things of the same day keep the order above.
	const place = ({ date }: { date: IsoDate | null }) =>
		date !== null && date > today ? today : (date ?? "");
	return items.sort((a, b) => place(b).localeCompare(place(a)));
}
