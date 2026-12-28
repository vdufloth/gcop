import type { ReactNode } from "react";
import { type Cents, formatBRL } from "../core/domain/money.ts";

export interface StatCard {
	label: string;
	valueCents: Cents;
	/** A short line under the amount ("pago a mais R$ 10,00"). */
	note?: ReactNode;
	/** A balance: in the colour of what is late when it is below zero. */
	redBelowZero?: boolean;
}

/**
 * Widest a character of an amount gets, in ems, in the fonts phones use
 * (semibold tabular digits). Deliberately on the wide side.
 */
const WIDEST_CHAR_EM = 0.72;

/**
 * The font size that fits an amount in its card without cutting it: money is
 * never truncated, so a long amount in a narrow card gets smaller instead. The
 * size follows the card's own width (`cqi`), up to the usual 1.25rem.
 *
 * Example: `amountFontSize("R$ 17.562,00")` → `"min(1.25rem, 11.57cqi)"`.
 */
export function amountFontSize(amount: string): string {
	const fitting = 100 / (amount.length * WIDEST_CHAR_EM);
	return `min(1.25rem, ${fitting.toFixed(2)}cqi)`;
}

/**
 * How many columns a number of cards gets, so no row is left with a gap: three
 * share the line (on a phone the last one takes the second row whole), and one
 * or two stop growing where they would look stretched.
 */
const COLUMNS: Record<number, string> = {
	1: "grid-cols-1 sm:max-w-xs",
	2: "grid-cols-2 sm:max-w-lg",
	3: "grid-cols-2 sm:grid-cols-3 [&>:last-child]:col-span-2 sm:[&>:last-child]:col-span-1",
};
const FOUR_COLUMNS = "grid-cols-2 md:grid-cols-4";

/** On a phone, one box with the figures side by side, wrapping when long. */
const COMPACT = {
	row: "max-sm:flex max-sm:flex-wrap max-sm:justify-between max-sm:gap-x-3 max-sm:gap-y-1 max-sm:rounded-lg max-sm:border max-sm:px-3 max-sm:py-2",
	card: "max-sm:[container-type:normal] max-sm:rounded-none max-sm:border-0 max-sm:p-0",
	label: "max-sm:text-xs",
	amount: "max-sm:mt-0 max-sm:text-sm!",
};

/**
 * Row of money totals (the figures of a month, the totals of a list).
 *
 * Example: `<StatCards cards={[{ label: "Recebido", valueCents: 20_000 }]} />`.
 * `compact` makes them one short box on a phone, over a list that should not
 * start too far down.
 */
export function StatCards({
	cards,
	compact = false,
}: {
	cards: StatCard[];
	compact?: boolean;
}) {
	const look = compact ? COMPACT : { row: "", card: "", label: "", amount: "" };
	return (
		<dl className={`grid gap-3 ${COLUMNS[cards.length] ?? FOUR_COLUMNS} ${look.row}`}>
			{cards.map((card) => {
				const amount = formatBRL(card.valueCents);
				const isRed = card.redBelowZero && card.valueCents < 0;
				return (
					<div
						key={card.label}
						className={`@container min-w-0 rounded-lg border p-3 sm:p-4 ${look.card}`}
					>
						<dt className={`text-sm text-muted-foreground ${look.label}`}>
							{card.label}
						</dt>
						<dd
							// The class is the size where `cqi` is not understood.
							className={`mt-1 text-base font-semibold whitespace-nowrap tabular-nums ${look.amount} ${
								isRed ? "text-urgency-overdue" : ""
							}`}
							style={{ fontSize: amountFontSize(amount) }}
						>
							{amount}
						</dd>
						{card.note ? (
							<dd className="mt-0.5 text-xs text-muted-foreground">{card.note}</dd>
						) : null}
					</div>
				);
			})}
		</dl>
	);
}
