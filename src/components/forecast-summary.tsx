import { useEffect, useRef, useState } from "react";
import type { Forecast } from "../core/domain/appointment.ts";
import { type BasisPoints, formatBRL, formatPercent } from "../core/domain/money.ts";

/**
 * Tax, commission, transfer and profit expected from an appointment. The numbers
 * come from `forecast()` in `core/domain/appointment.ts`; nothing is calculated here.
 * Without a forecast (a field of the form is invalid) every value shows "—":
 * a number that would not be saved is never shown.
 *
 * Example: `<ForecastSummary forecast={forecast(appointment)} hasInvoice taxRateBps={600}
 * commissionRateBps={4000} />`.
 */
export function ForecastSummary({
	forecast,
	hasInvoice,
	taxRateBps,
	commissionRateBps,
	announce = false,
}: {
	forecast: Forecast | null;
	hasInvoice: boolean;
	taxRateBps: BasisPoints;
	/** Null while the commission typed is not a percentage. */
	commissionRateBps: BasisPoints | null;
	/** Also tell screen readers when the numbers change (see `CalmAnnouncement`). */
	announce?: boolean;
}) {
	const commission =
		commissionRateBps === null
			? "Comissão"
			: `Comissão (${formatPercent(commissionRateBps)})`;
	const rows = [
		{
			label: hasInvoice
				? `Imposto (${formatPercent(taxRateBps)})`
				: "Imposto (sem nota)",
			valueCents: forecast?.taxCents,
		},
		{ label: commission, valueCents: forecast?.commissionCents },
		{ label: "Repasse (comissão + material)", valueCents: forecast?.transferCents },
		{ label: "Lucro previsto", valueCents: forecast?.profitCents },
	];
	const spoken = `Prévia: ${rows
		.map((row) => `${row.label}, ${valueText(row.valueCents)}`)
		.join("; ")}.`;
	return (
		<>
			{announce ? <CalmAnnouncement text={spoken} /> : null}
			<dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-4">
				{rows.map((row) => (
					<div key={row.label} className="min-w-0">
						<dt className="text-xs text-muted-foreground">{row.label}</dt>
						<dd className="mt-0.5 font-medium tabular-nums">
							{valueText(row.valueCents)}
						</dd>
					</div>
				))}
			</dl>
		</>
	);
}

function valueText(cents: number | undefined): string {
	return cents === undefined ? "—" : formatBRL(cents);
}

/** How long the numbers must stay put before they are read out. */
const ANNOUNCE_DELAY_MS = 1200;

/**
 * A polite live region that says `text` once it stopped changing for a
 * moment: typing "1500" in the amount is one announcement, not four. Nothing
 * is said when the form opens, only after a change.
 */
function CalmAnnouncement({ text }: { text: string }) {
	const [said, setSaid] = useState("");
	const initial = useRef<string | null>(text);
	useEffect(() => {
		if (text === initial.current) return;
		initial.current = null;
		const timer = setTimeout(() => setSaid(text), ANNOUNCE_DELAY_MS);
		return () => clearTimeout(timer);
	}, [text]);
	return (
		<p role="status" aria-live="polite" className="sr-only">
			{said}
		</p>
	);
}
