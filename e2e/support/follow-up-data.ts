/*
 * Invented data shared by the follow-up seed and specs. Plain data only: the
 * seed runs with Node alone and must not load Playwright.
 */

/**
 * Closed follow-ups seeded in "oficina-listas": more than two pages. The first
 * ones have the day they were closed; the others, as before the app kept it, none.
 */
export const CLOSED_FOLLOW_UPS = { dated: 55, undated: 50 };
export const CLOSED_PATIENT = "Paciente Muitos Retornos";
/** The one closed before all: last of the list. Its name has an accent. */
export const OLDEST_CLOSED_PATIENT = "Érica Retorno Antigo";

/** The appointment seeded in "oficina-retornos" for the follow-up planned from it. */
export const FOLLOW_UP_ORIGIN = {
	patient: "Paciente Com Atendimento",
	date: "2027-03-10",
	procedure: "Limpeza",
	amount: 10000,
};
