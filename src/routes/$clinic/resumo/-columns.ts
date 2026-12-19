import { type SummaryTotals, transferOf } from "../../../core/domain/summary.ts";
import type { StatementPartner } from "../../../core/use-cases/summaries.ts";

/** One column of the yearly statement, in the spreadsheet's order. */
export interface StatementColumn {
	key: string;
	label: string;
	/** A count is shown as a plain number; everything else is money. */
	count?: boolean;
	/** The figure of this column in a month, or in the year's totals. */
	value: (row: SummaryTotals) => number;
}

/**
 * The columns of the statement: the fixed ones plus one transfer column per
 * partner owed anything in the year.
 *
 * Example: `statementColumns([{ partnerId, name: "Parceira A" }])` has a
 * "Repasse Parceira A" column between "Material" and "Lucro antes dos custos fixos".
 */
export function statementColumns(partners: StatementPartner[]): StatementColumn[] {
	const transfers = partners.map(
		(partner): StatementColumn => ({
			key: `transfer:${partner.partnerId}`,
			label: `Repasse ${partner.name}`,
			value: (row) => transferOf(row, partner.partnerId),
		}),
	);
	return [
		{
			key: "entries",
			label: "Lançamentos",
			count: true,
			value: (row) => row.entryCount,
		},
		{ key: "revenue", label: "Faturamento", value: (row) => row.revenueCents },
		{ key: "received", label: "Recebido", value: (row) => row.receivedCents },
		{ key: "tax", label: "Imposto", value: (row) => row.taxCents },
		{ key: "commission", label: "Comissões", value: (row) => row.commissionCents },
		{ key: "material", label: "Material", value: (row) => row.materialCents },
		...transfers,
		{
			key: "profit",
			label: "Lucro antes dos custos fixos",
			value: (row) => row.profitBeforeFixedCostsCents,
		},
		{ key: "fixed", label: "Custos fixos", value: (row) => row.fixedCostsCents },
		{ key: "net", label: "Lucro líquido", value: (row) => row.netProfitCents },
		{ key: "open", label: "Em aberto", value: (row) => row.openCents },
	];
}

/**
 * Whether a month has nothing at all: no entries, receipts or fixed costs.
 *
 * Example: `isQuietMonth(summaryOfAnEmptyMonth)` → `true`.
 */
export function isQuietMonth(row: SummaryTotals): boolean {
	return (
		row.entryCount === 0 &&
		row.receivedCents === 0 &&
		row.fixedCostsCents === 0 &&
		row.materialCents === 0
	);
}
