/*
 * Invented patients seeded into "oficina-pacientes" for the list's pages and
 * the search by the guardian. No test writes patients with these names.
 */

/** More patients matching one search than a page holds (50): two pages. */
export const PAGED_PATIENT_PREFIX = "Paciente Paginado";
export const PAGED_PATIENTS = Array.from(
	{ length: 55 },
	(_, index) => `${PAGED_PATIENT_PREFIX} ${String(index + 1).padStart(2, "0")}`,
);

/** A child found by the guardian's name, which shares nothing with the child's. */
export const GUARDED_PATIENT = {
	name: "Criança Encontrada",
	guardianName: "Responsável Procurada Exemplo",
	/** What the test types: part of the guardian's name, without accents. */
	query: "procurada exemplo",
};

/**
 * The widest row the patient table must hold without cutting anything: long
 * names, a phone, a birth date with the age, a last visit and an overdue
 * follow-up. Sorted first ("ana…"), so it is on the first page.
 */
export const WIDE_PATIENT = {
	name: "Ana Beatriz Cavalcanti de Albuquerque Exemplo Teste",
	guardianName: "Responsável Com Um Nome Muito Comprido da Silva Exemplo",
	guardianPhone: "11987654321",
	birthDate: "2020-05-17",
	visit: "2027-03-01",
	/** Before the suite's today (15/03/2027): overdue. */
	dueDate: "2027-03-02",
};

/** A patient with a note of an earlier day, locked by now: it only takes complements. */
export const NOTED_PATIENT = {
	name: "Paciente Com Anotação Antiga",
	writtenOn: "2027-03-10",
	text: "Profilaxia e flúor. Cárie inicial a acompanhar.",
};
