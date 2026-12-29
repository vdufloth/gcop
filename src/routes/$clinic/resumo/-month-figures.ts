import { type Cents, formatBRL } from "../../../core/domain/money.ts";
import type { MonthlySummary } from "../../../core/domain/summary.ts";
import { counted } from "../../../core/domain/text.ts";
import type { PartnerTransfer } from "../../../core/domain/transfers.ts";

/** A label, a line under it and an amount: a row of the month, on screen and on paper. */
export interface FigureLine {
	/** When two rows may have the same label. */
	key?: string;
	label: string;
	note?: string;
	cents: Cents;
	strong?: boolean;
}

/**
 * The month's result from what was received down to net profit: each line is
 * a column of the yearly table. A deduction says so once, in its label
 * ("(−) Imposto"), and shows the amount as it is.
 *
 * Example: `resultFigures(march).at(-1)?.label` → `"(=) Lucro líquido"`.
 */
export function resultFigures(summary: MonthlySummary): FigureLine[] {
	return [
		{
			label: "Recebido",
			note: "pela data do pagamento",
			cents: summary.receivedCents,
		},
		{
			label: "(−) Imposto",
			note: "das notas emitidas no mês; vence no mês seguinte",
			cents: summary.taxCents,
		},
		{
			label: "(−) Comissões",
			note: "sobre os recebimentos do mês",
			cents: summary.commissionCents,
		},
		{
			label: "(−) Material repassado",
			note: "dos atendimentos do mês",
			cents: summary.materialCents,
		},
		{
			label: "(=) Lucro antes das despesas",
			cents: summary.profitBeforeExpensesCents,
			strong: true,
		},
		{
			label: "(−) Despesas",
			note: "vencendo no mês, pagas ou não",
			cents: summary.expensesCents,
		},
		{ label: "(=) Lucro líquido", cents: summary.netProfitCents, strong: true },
	];
}

/** Example: `transferNote(row)` → `"comissão R$ 60,00 + material R$ 0,00"`. */
export function transferNote(
	row: Pick<PartnerTransfer, "commissionCents" | "materialCents">,
): string {
	return `comissão ${formatBRL(row.commissionCents)} + material ${formatBRL(row.materialCents)}`;
}

/** Example: `invoicesNote(3)` → `"3 notas emitidas"`. */
export function invoicesNote(count: number): string {
	return count === 0
		? "nenhuma nota emitida"
		: counted(count, "nota emitida", "notas emitidas");
}
