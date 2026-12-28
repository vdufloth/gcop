/*
 * Invented records of the workshop "oficina-inicio", which no test changes:
 * an alert window of its own, a patient planned twice on the same day and
 * amounts as large as the cards must hold. Money in integer cents.
 */

export const HOME_ALERT_DAYS = 3;

/** Wider than a third of a phone's line. */
export const HOME_PARTNER = "Parceira Nome Inventado Comprido";

/** Deactivated after the follow-up was planned, which stays open. */
export const HOME_INACTIVE_PATIENT = "Paciente Inativo";

/** Follow-ups due on 17/03 and 18/03 (the last day of the alert), and past it. */
export const HOME_FOLLOW_UPS = [
	{ patient: "teste", dueDate: "2027-03-17" },
	{ patient: "dois", dueDate: "2027-03-18" },
	{ patient: "inativo", dueDate: "2027-03-18" },
	{ patient: "dois", dueDate: "2027-03-19" },
] as const;

/** "Paciente Teste" again on 17/03: with the follow-up of that day, one visit. */
export const HOME_APPOINTMENTS = [
	{ patient: "teste", date: "2027-03-17", amount: 123_456_789 },
	{ patient: "teste", date: "2027-03-15", amount: 1_000_000_000 },
] as const;

/** Paid by the clinic this month: the net profit is a large loss. */
export const HOME_EXPENSE = 1_000_000_000;
