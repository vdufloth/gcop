/*
 * Invented names of over a hundred letters without a space, for every column
 * of text in "oficina-nomes": the table and the cards must break them, not grow.
 * Read-only.
 */

const UNBROKEN = "Comprido".repeat(13);

export const LONG_NAMES = {
	patient: `Paciente${UNBROKEN}`,
	guardian: `Responsavel${UNBROKEN}`,
	partner: `Parceira${UNBROKEN}`,
	procedure: `Procedimento${UNBROKEN}`,
	method: `Forma${UNBROKEN}`,
	payer: `Pagador${UNBROKEN}`,
	description: `Descricao${UNBROKEN}`,
	notes: `Observacao${UNBROKEN}`,
	group: `Grupo${UNBROKEN}`,
	category: `Categoria${UNBROKEN}`,
};

/** Ordinary names beside them, whose words must stay whole. */
export const ORDINARY_NAMES = {
	patient: "Paciente Maximiliano Exemplo",
	guardian: "Responsável Guilhermina Exemplo",
	partner: "Parceira Fernanda Exemplo",
	procedure: "Restauração complementar",
	method: "Transferência bancária",
	group: "Manutenção de equipamentos odontológicos e do consultório",
};

export const LONG_NAMES_MONTH = "2027-03";
