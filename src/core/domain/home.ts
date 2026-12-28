import { addDays, daysBetween, formatDate, type IsoDate, weekdayOf } from "./dates.ts";
import type { FollowUpStatus } from "./follow-up.ts";
import type { Cents } from "./money.ts";
import { compareNames, counted, searchKey } from "./text.ts";

/*
 * What the home screen puts together from different records: who comes in the
 * next days (follow-ups and appointments already dated ahead) and what is
 * still to be received (appointments with a balance and other revenue).
 */

interface Visit {
	id: string;
	date: IsoDate;
	patientId: string;
	patientName: string;
	/** False: the patient was deactivated and the visit stayed open. */
	patientActive: boolean;
	/** Guardian or birth date, to tell patients of the same name apart. */
	patientHint: string | null;
	whatsAppUrl: string | null;
}

/** A patient expected in the next days, from an open follow-up or an appointment. */
export type UpcomingVisit =
	| (Visit & {
			of: "followUp";
			status: FollowUpStatus;
	  })
	| (Visit & {
			of: "appointment";
			procedureName: string | null;
			partnerName: string | null;
	  });

export interface UpcomingWindow {
	/** Open follow-ups due from today on. */
	followUps: { from: IsoDate; to: IsoDate };
	/** Appointments from tomorrow on: today's are being recorded, not awaited. */
	appointments: { from: IsoDate; to: IsoDate };
}

/**
 * The days "próximos atendimentos" covers, both ends included. With an alert
 * of 0 days the window of appointments is empty (it ends before it starts).
 *
 * Example: `upcomingWindow("2027-03-15", 15).appointments` → `{ from:
 * "2027-03-16", to: "2027-03-30" }`.
 */
export function upcomingWindow(today: IsoDate, alertDays: number): UpcomingWindow {
	const to = addDays(today, alertDays);
	return {
		followUps: { from: today, to },
		appointments: { from: addDays(today, 1), to },
	};
}

/** Which record stands for a visit planned twice: the most certain one. */
function certainty(visit: UpcomingVisit): number {
	if (visit.of === "appointment") return 0;
	return visit.status === "scheduled" ? 1 : 2;
}

/** One visit out of two of the same patient and day, with the contact of either. */
function sameVisit(a: UpcomingVisit, b: UpcomingVisit): UpcomingVisit {
	const [kept, other] = certainty(b) < certainty(a) ? [b, a] : [a, b];
	return {
		...kept,
		patientHint: kept.patientHint ?? other.patientHint,
		whatsAppUrl: kept.whatsAppUrl ?? other.whatsAppUrl,
	};
}

/**
 * The visits by date, then by the patient's name. The same patient on the same
 * day is one visit: the appointment stands for it, then a scheduled follow-up,
 * then one not scheduled yet. The appointment keeps the follow-up's contact.
 *
 * Example: a follow-up and an appointment of one patient on 20/03 → only the appointment.
 */
export function mergeUpcoming(visits: readonly UpcomingVisit[]): UpcomingVisit[] {
	const byDay = new Map<string, UpcomingVisit>();
	for (const visit of visits) {
		const key = `${visit.date} ${visit.patientId}`;
		const kept = byDay.get(key);
		byDay.set(key, kept ? sameVisit(kept, visit) : visit);
	}
	return [...byDay.values()].sort(
		(a, b) =>
			a.date.localeCompare(b.date) ||
			compareNames(a.patientName, b.patientName) ||
			a.id.localeCompare(b.id),
	);
}

/** Whose a row of a list is. */
export interface NamedRow {
	id: string;
	name: string;
}

/**
 * Which rows of a list have the name of somebody else in it, case and accents
 * ignored: they need something more to be told apart. The same person twice
 * does not.
 *
 * Example: `haveHomonym([{ id: "1", name: "Ágata" }, { id: "2", name: "agata" },
 * { id: "3", name: "Bia" }, { id: "3", name: "Bia" }])` → `[true, true, false, false]`.
 */
export function haveHomonym(rows: readonly NamedRow[]): boolean[] {
	const keys = rows.map(({ id, name }) => ({ id, key: searchKey(name) }));
	return keys.map((row) =>
		keys.some((other) => other.id !== row.id && other.key === row.key),
	);
}

/** What orders a charge: its date and whether it is past it. */
export interface Charge {
	/** The appointment's date, or the date other revenue is expected on. */
	date: IsoDate;
	/** Other revenue past its date. An appointment has no due date: never overdue. */
	overdue: boolean;
}

/**
 * Overdue first, then by date; ties stay in the order given.
 *
 * Example: `orderCharges([march1, overdueSince3])` → `[overdueSince3, march1]`.
 */
export function orderCharges<Item extends Charge>(charges: readonly Item[]): Item[] {
	return [...charges].sort(
		(a, b) => Number(b.overdue) - Number(a.overdue) || a.date.localeCompare(b.date),
	);
}

export interface ChargeTotals {
	count: number;
	totalCents: Cents;
	overdueCount: number;
}

/**
 * "Cobranças em aberto": the balances of the appointments of any month plus
 * the other revenue still expected. The home and the "Em aberto" screen show
 * this same total.
 *
 * Example: `chargeTotals({ count: 1, openCents: 10_000 }, [{ amountCents:
 * 5000, overdue: true }])` → `{ count: 2, totalCents: 15_000, overdueCount: 1 }`.
 */
export function chargeTotals(
	appointments: { count: number; openCents: Cents },
	revenues: readonly { amountCents: Cents; overdue: boolean }[],
): ChargeTotals {
	return {
		count: appointments.count + revenues.length,
		totalCents: revenues.reduce(
			(total, revenue) => total + revenue.amountCents,
			appointments.openCents,
		),
		overdueCount: revenues.filter((revenue) => revenue.overdue).length,
	};
}

/**
 * The tip of the upcoming lists, with the clinic's own number of days.
 *
 * Example: `upcomingTip(15)` → `"Mostrando próximos 15 dias"`; `upcomingTip(1)`
 * → `"Mostrando hoje e amanhã"`.
 */
export function upcomingTip(alertDays: number): string {
	if (alertDays === 0) return "Mostrando só hoje";
	if (alertDays === 1) return "Mostrando hoje e amanhã";
	return `Mostrando próximos ${alertDays} dias`;
}

/** The same window with nothing in it: "Nada previsto para os próximos 15 dias." */
export function nothingUpcoming(alertDays: number): string {
	if (alertDays === 0) return "Nada previsto para hoje.";
	if (alertDays === 1) return "Nada previsto para hoje e amanhã.";
	return `Nada previsto para os próximos ${alertDays} dias.`;
}

/**
 * A day of the next ones in a word: "Hoje", "Amanhã" or the day of the week.
 *
 * Example: `dayWord("2027-03-20", "2027-03-15")` → `"Sábado"`.
 */
export function dayWord(date: IsoDate, today: IsoDate): string {
	const days = daysBetween(today, date);
	if (days === 0) return "Hoje";
	if (days === 1) return "Amanhã";
	const weekday = weekdayOf(date);
	return weekday.charAt(0).toUpperCase() + weekday.slice(1);
}

/**
 * Since when a charge is open, or for when it is.
 *
 * Example: overdue since 03/03, on 15/03 → `"Atrasada há 12 dias"`; an
 * appointment of 01/03 → `"Desde 01/03/2027"`; one of 05/04 → `"Para 05/04/2027"`.
 */
export function chargeWhen({ date, overdue }: Charge, today: IsoDate): string {
	const days = daysBetween(date, today);
	if (overdue) return `Atrasada há ${counted(days, "dia", "dias")}`;
	if (days === 0) return "Para hoje";
	return `${days > 0 ? "Desde" : "Para"} ${formatDate(date)}`;
}
