/*
 * Workshop clinics: where specs that change data work. A spec file writes only
 * to its own workshop; "exemplo" is read-only, because every figure asserted
 * against the calculator depends on it staying as seeded.
 *
 * The names sort after "Clínica Exemplo", so "/" keeps opening "exemplo".
 */

export interface Workshop {
	slug: string;
	name: string;
}

export const WORKSHOPS = {
	settings: { slug: "oficina-cadastros", name: "Oficina Cadastros" },
	frozenRates: { slug: "oficina-percentuais", name: "Oficina Percentuais" },
	patients: { slug: "oficina-pacientes", name: "Oficina Pacientes" },
	appointments: { slug: "oficina-atendimentos", name: "Oficina Atendimentos" },
	appointmentsEdit: { slug: "oficina-edicao", name: "Oficina Edição" },
	receipts: { slug: "oficina-recebimentos", name: "Oficina Recebimentos" },
	otherRevenue: { slug: "oficina-receitas", name: "Oficina Receitas" },
	invoices: { slug: "oficina-notas", name: "Oficina Notas" },
	followUps: { slug: "oficina-retornos", name: "Oficina Retornos" },
	home: { slug: "oficina-inicio", name: "Oficina Início" },
	homeReceipts: { slug: "oficina-cobrancas", name: "Oficina Cobranças" },
	homeRevenue: { slug: "oficina-primeira", name: "Oficina Primeira" },
	homonyms: { slug: "oficina-homonimos", name: "Oficina Homônimos" },
	expenses: { slug: "oficina-despesas", name: "Oficina Despesas" },
	recurring: { slug: "oficina-recorrencias", name: "Oficina Recorrências" },
	session: { slug: "oficina-sessao", name: "Oficina Sessão" },
	formErrors: { slug: "oficina-campos", name: "Oficina Campos" },
	logo: { slug: "oficina-logo", name: "Oficina Logo" },
	longLists: { slug: "oficina-listas", name: "Oficina Listas" },
	theme: { slug: "oficina-tema", name: "Oficina Tema" },
	longNames: { slug: "oficina-nomes", name: "Oficina Nomes" },
	transfers: { slug: "oficina-repasses", name: "Oficina Repasses" },
	prices: { slug: "oficina-precos", name: "Oficina Preços" },
	backDialogs: { slug: "oficina-voltar", name: "Oficina Voltar" },
} satisfies Record<string, Workshop>;

export type WorkshopKey = keyof typeof WORKSHOPS;
