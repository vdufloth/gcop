/**
 * What a group of expenses means for the monthly result. "result": its
 * expenses come out of the net profit of the Resumo. "cash_only": they are
 * money that left (the DFC shows them) but not a cost the Resumo should take
 * out again: the tax guide (the Resumo already calculates the tax on each
 * receipt), equipment bought, profit taken by the owners.
 */
export type ExpenseGroupKind = "result" | "cash_only";

export const EXPENSE_GROUP_KINDS: readonly ExpenseGroupKind[] = ["result", "cash_only"];

export interface DefaultGroup {
	name: string;
	kind: ExpenseGroupKind;
	categories: readonly string[];
}

/**
 * The chart of accounts every clinic starts with. Generic on purpose: the
 * clinic renames, moves and deactivates what it does not use.
 */
export const DEFAULT_CHART: readonly DefaultGroup[] = [
	{
		name: "Pessoal",
		kind: "result",
		categories: ["Salários e encargos", "Pró-labore", "Benefícios"],
	},
	{
		name: "Ocupação",
		kind: "result",
		categories: [
			"Aluguel e condomínio",
			"Energia e água",
			"Internet e telefone",
			"Limpeza e manutenção",
		],
	},
	{
		name: "Operação clínica",
		kind: "result",
		categories: ["Materiais e insumos", "Laboratório", "Esterilização e descarte"],
	},
	{
		name: "Administrativo",
		kind: "result",
		categories: [
			"Contabilidade",
			"Sistemas e assinaturas",
			"Tarifas bancárias e maquininha",
			"Taxas e anuidades",
			"Outras despesas",
		],
	},
	{ name: "Marketing", kind: "result", categories: ["Marketing e anúncios"] },
	{ name: "Impostos", kind: "cash_only", categories: ["Impostos sobre a receita"] },
	{
		name: "Investimentos e retiradas",
		kind: "cash_only",
		categories: ["Equipamentos", "Distribuição de lucros"],
	},
];

/**
 * The kind of each category, through its group.
 *
 * Example: `kindByCategory(groups, categories)("cat-1")` → `"result"`.
 */
export function kindByCategory(
	groups: readonly { id: string; kind: ExpenseGroupKind }[],
	categories: readonly { id: string; groupId: string }[],
): (categoryId: string) => ExpenseGroupKind | undefined {
	const kinds = new Map(groups.map((group) => [group.id, group.kind]));
	const byCategory = new Map(
		categories.map((category) => [category.id, kinds.get(category.groupId)]),
	);
	return (categoryId) => byCategory.get(categoryId);
}
