/*
 * The invented appointments the workshop "oficina-percentuais" is seeded with,
 * shared by the seed (which writes them) and the spec (which reads them back
 * after changing the rates). Money in integer cents.
 */

/** Its patient names the appointment in the lists: one appointment each. */
export const FROZEN_PATIENT = "Paciente Congelado";
export const UNINVOICED_PATIENT = "Paciente Sem Nota";

/** Created with invoice at 6% tax and Parceira A at 40%; partly received. */
export const FROZEN_APPOINTMENT = {
	date: "2027-03-10",
	amount: 100009,
	material: 5000,
	received: 40009,
};

/** Created without invoice while the tax rate was 6%; nothing received. */
export const UNINVOICED_APPOINTMENT = { date: "2027-03-11", amount: 20050 };

/** The rates the clinic was born with and the ones the spec changes to. */
export const TAX_AT_SEED_BPS = 600;
export const TAX_AFTER_BPS = 1000;
export const PARTNER_A_BPS = 4000;
