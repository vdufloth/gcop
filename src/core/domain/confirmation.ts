import { overpaymentCents } from "./appointment.ts";
import { type IsoDate, isFarFromToday, isRecordDate } from "./dates.ts";
import type { Cents } from "./money.ts";

/**
 * Two-step confirmation of the forms: something allowed but probably a mistake
 * (paying more than the balance, a date years away) is shown as a warning and
 * saved only when the user submits the very same thing again.
 */
export type Concern =
	/** More was (or would be) received than the appointment's amount. */
	| { kind: "overpayment"; excessCents: Cents; balanceCents: Cents }
	/** The date is more than a year from today. */
	| { kind: "far-date"; date: IsoDate }
	/** The invoice's issue date is more than a year from today. */
	| { kind: "far-invoice"; date: IsoDate }
	/** The invoice is above the value of what it is for. */
	| { kind: "invoice-excess"; excessCents: Cents };

/**
 * A date outside what is accepted at all is not a question to confirm: the
 * save refuses it with its own message, so asking first would only add a step.
 *
 * Example: `farDateConcern("2031-01-01", "2027-03-15")` → one "far-date".
 */
export function farDateConcern(date: IsoDate, today: IsoDate): Concern[] {
	const askable = isRecordDate(date, today) && isFarFromToday(date, today);
	return askable ? [{ kind: "far-date", date }] : [];
}

/**
 * What to warn about before saving a receipt of `amountCents` on an appointment with
 * `balanceCents` still to receive (the receipt being edited not counted), or on
 * other revenue of which `balanceCents` was expected.
 *
 * Example: `receiptConcerns({ balanceCents: 10_000, amountCents: 12_000,
 * date: "2027-03-10", today: "2027-03-15" })` → one "overpayment" of 2000.
 */
export function receiptConcerns(input: {
	balanceCents: Cents;
	amountCents: Cents;
	date: IsoDate;
	today: IsoDate;
}): Concern[] {
	const excessCents = overpaymentCents(input.balanceCents, input.amountCents);
	const balanceCents = Math.max(0, input.balanceCents);
	const overpayment: Concern[] =
		excessCents > 0 ? [{ kind: "overpayment", excessCents, balanceCents }] : [];
	return [...overpayment, ...farDateConcern(input.date, input.today)];
}

/**
 * What to warn about before saving an appointment: an amount below what was already
 * received for it, and a date far from today.
 *
 * Example: `appointmentConcerns({ amountCents: 10_000, receivedCents: 15_000,
 * date: "2027-03-10", today: "2027-03-15" })` → one "overpayment" of 5000.
 */
export function appointmentConcerns(input: {
	amountCents: Cents;
	receivedCents: Cents;
	date: IsoDate;
	today: IsoDate;
}): Concern[] {
	const excessCents = Math.max(0, input.receivedCents - input.amountCents);
	const overpayment: Concern[] =
		excessCents > 0 ? [{ kind: "overpayment", excessCents, balanceCents: 0 }] : [];
	return [...overpayment, ...farDateConcern(input.date, input.today)];
}

/**
 * What to warn about before saving an invoice: a date years away, and an
 * amount above `valueCents`, when that is given.
 *
 * Example: `invoiceConcerns({ issueDate: today, amountCents: 60_000,
 * valueCents: 50_000, today })` → one "invoice-excess" of 10_000.
 */
export function invoiceConcerns(input: {
	issueDate: IsoDate;
	amountCents: Cents;
	valueCents?: Cents;
	today: IsoDate;
}): Concern[] {
	const { issueDate, amountCents, valueCents = amountCents, today } = input;
	const excessCents = amountCents - valueCents;
	const far = farDateConcern(issueDate, today).length > 0;
	return [
		...(excessCents > 0 ? [{ kind: "invoice-excess" as const, excessCents }] : []),
		...(far ? [{ kind: "far-invoice" as const, date: issueDate }] : []),
	];
}

/**
 * Identifies exactly what was warned about, so agreeing to one thing never
 * confirms another: change the amount or the date and the question comes back.
 * Null when there is nothing to confirm.
 *
 * Example: `concernsKey([{ kind: "far-date", date: "2031-01-01" }])` → `"far-date:2031-01-01"`.
 */
export function concernsKey(concerns: Concern[]): string | null {
	if (concerns.length === 0) return null;
	return concerns
		.map((concern) =>
			"excessCents" in concern
				? `${concern.kind}:${concern.excessCents}`
				: `${concern.kind}:${concern.date}`,
		)
		.join("|");
}

/**
 * Whether the form must stop and ask: there is something to warn about and it
 * is not what the user already confirmed (`confirmedKey`, from `concernsKey`).
 *
 * Example: `mustConfirm(concerns, null)` → `true`; after the user confirms,
 * `mustConfirm(concerns, concernsKey(concerns))` → `false`.
 */
export function mustConfirm(concerns: Concern[], confirmedKey: string | null): boolean {
	const key = concernsKey(concerns);
	return key !== null && key !== confirmedKey;
}
