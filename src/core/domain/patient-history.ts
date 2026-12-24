import type { IsoDate } from "./dates.ts";

/** What the patient's history can be narrowed to. */
export type HistoryKind = "note" | "form" | "teeth" | "appointment" | "followUp";

/** What each source needs to have to go on the timeline. */
interface Sources<Note, Form, Teeth, Entry, FollowUp> {
	notes: readonly Note[];
	forms: readonly Form[];
	/** What was marked on the teeth, one item for each day. */
	teeth: readonly Teeth[];
	entries: readonly Entry[];
	followUps: readonly FollowUp[];
	/** What is dated after it did not happen yet. */
	today: IsoDate;
}

export type HistoryItem<Note, Form, Teeth, Entry, FollowUp> = {
	/** Null for what never had a date (a follow-up closed without one). */
	date: IsoDate | null;
	/** More than one for a note about an appointment. */
	kinds: readonly HistoryKind[];
} & (
	| { of: "note"; note: Note }
	| { of: "form"; form: Form }
	| { of: "teeth"; teeth: Teeth }
	| { of: "appointment"; entry: Entry }
	| { of: "followUp"; followUp: FollowUp }
);

/**
 * What happened with a patient, the newest first: notes, completed health
 * forms, tooth marks, appointments and follow-ups already closed. An appointment with a
 * note shows once, as the note. What is still to come is not history; a
 * follow-up closed before its date sits with what happened today.
 *
 * Example: `patientHistory({ notes, forms, teeth, entries, followUps, today })`.
 */
export function patientHistory<
	Note extends { date: IsoDate; entry: { id: string } | null },
	Form extends { date: IsoDate; status: string },
	Teeth extends { date: IsoDate },
	Entry extends { id: string; date: IsoDate },
	FollowUp extends { dueDate: IsoDate | null; status: string },
>({
	notes,
	forms,
	teeth,
	entries,
	followUps,
	today,
}: Sources<Note, Form, Teeth, Entry, FollowUp>): HistoryItem<
	Note,
	Form,
	Teeth,
	Entry,
	FollowUp
>[] {
	const noted = new Set(notes.map((note) => note.entry?.id));
	const items: HistoryItem<Note, Form, Teeth, Entry, FollowUp>[] = [
		// The latest written first, for those of the same day.
		...[...notes].reverse().map((note) => ({
			of: "note" as const,
			date: note.date,
			kinds: note.entry ? (["note", "appointment"] as const) : (["note"] as const),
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
		...entries
			.filter((entry) => entry.date <= today && !noted.has(entry.id))
			.map((entry) => ({
				of: "appointment" as const,
				date: entry.date,
				kinds: ["appointment"] as const,
				entry,
			})),
		...followUps
			.filter(({ status }) => status === "attended" || status === "dropped")
			.map((followUp) => ({
				of: "followUp" as const,
				date: followUp.dueDate,
				kinds: ["followUp"] as const,
				followUp,
			})),
	];
	// Stable: things of the same day keep the order above.
	const place = ({ date }: { date: IsoDate | null }) =>
		date !== null && date > today ? today : (date ?? "");
	return items.sort((a, b) => place(b).localeCompare(place(a)));
}
