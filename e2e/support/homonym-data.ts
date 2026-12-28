/*
 * Invented records of the workshop "oficina-homonimos", which no test changes:
 * two patients whose names differ only in case and accents, both next in line
 * (one by a follow-up, the other by an appointment of a partner with a long
 * name) and both owing, beside an overdue amount of thousands. Plain data only: the
 * seed runs with Node alone. Money in integer cents.
 */

export const TWINS = [
	{ name: "Ágata Exemplo da Silva", hint: "Resp. Responsável Gêmea" },
	{ name: "agata exemplo da silva", hint: "Nasc. 17/05/2020" },
] as const;

/** Of the appointment of the second homonym. */
export const LONG_PARTNER = "Parceira De Nome Bem Comprido Para Caber Numa Linha";

/** Of other revenue expected 64 days before today. */
export const LATE_CHARGE = { expected: "2027-01-10", amount: 1_234_567 };
/** Of an appointment of each homonym. */
export const TWIN_CHARGE = 123_456;
