import { type Cents, formatBRL } from "../core/domain/money.ts";

export interface StatCard {
	label: string;
	valueCents: Cents;
}

/**
 * Row of money totals (month figures on the home, totals of a list).
 *
 * Example: `<StatCards cards={[{ label: "Recebido", valueCents: 20_000 }]} />`.
 */
export function StatCards({ cards }: { cards: StatCard[] }) {
	return (
		<dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
			{cards.map((card) => (
				<div key={card.label} className="min-w-0 rounded-lg border p-3 sm:p-4">
					<dt className="text-sm text-muted-foreground">{card.label}</dt>
					<dd className="mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl">
						{formatBRL(card.valueCents)}
					</dd>
				</div>
			))}
		</dl>
	);
}
