import type { Forecast } from "../core/domain/entry.ts";
import { type BasisPoints, formatBRL, formatPercent } from "../core/domain/money.ts";

/**
 * Tax, commission, transfer and profit expected from an entry. The numbers
 * come from `forecast()` in `core/domain/entry.ts`; nothing is calculated here.
 *
 * Example: `<ForecastSummary forecast={forecast(entry)} hasInvoice taxRateBps={600}
 * commissionRateBps={4000} />`.
 */
export function ForecastSummary({
	forecast,
	hasInvoice,
	taxRateBps,
	commissionRateBps,
}: {
	forecast: Forecast;
	hasInvoice: boolean;
	taxRateBps: BasisPoints;
	commissionRateBps: BasisPoints;
}) {
	const rows = [
		{
			label: hasInvoice
				? `Imposto (${formatPercent(taxRateBps)})`
				: "Imposto (sem nota)",
			valueCents: forecast.taxCents,
		},
		{
			label: `Comissão (${formatPercent(commissionRateBps)})`,
			valueCents: forecast.commissionCents,
		},
		{ label: "Repasse (comissão + material)", valueCents: forecast.transferCents },
		{ label: "Lucro previsto", valueCents: forecast.profitCents },
	];
	return (
		<dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-4">
			{rows.map((row) => (
				<div key={row.label} className="min-w-0">
					<dt className="text-xs text-muted-foreground">{row.label}</dt>
					<dd className="mt-0.5 font-medium tabular-nums">
						{formatBRL(row.valueCents)}
					</dd>
				</div>
			))}
		</dl>
	);
}
