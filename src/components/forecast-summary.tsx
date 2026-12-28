import { useEffect, useRef, useState } from "react";
import type { Forecast } from "../core/domain/appointment.ts";
import {
	type BasisPoints,
	type Cents,
	formatBRL,
	formatPercent,
} from "../core/domain/money.ts";

interface ForecastTerms {
	forecast: Forecast | null;
	hasInvoice: boolean;
	taxRateBps: BasisPoints;
	/** Null while the commission typed is not a percentage. */
	commissionRateBps: BasisPoints | null;
}

/** What the tax and the commission are called, with their rates. */
function rateLabels({ hasInvoice, taxRateBps, commissionRateBps }: ForecastTerms) {
	return {
		tax: hasInvoice ? `Imposto (${formatPercent(taxRateBps)})` : "Imposto (sem nota)",
		commission:
			commissionRateBps === null
				? "Comissão"
				: `Comissão (${formatPercent(commissionRateBps)})`,
	};
}

function forecastRows(terms: ForecastTerms) {
	const { forecast } = terms;
	const labels = rateLabels(terms);
	return [
		{ label: labels.tax, valueCents: forecast?.taxCents },
		{ label: labels.commission, valueCents: forecast?.commissionCents },
		{ label: "Repasse (comissão + material)", valueCents: forecast?.transferCents },
		{ label: "Lucro previsto", valueCents: forecast?.profitCents },
	];
}

function spokenForecast(terms: ForecastTerms): string {
	const said = forecastRows(terms).map(
		(row) => `${row.label}, ${valueText(row.valueCents)}`,
	);
	return `Prévia: ${said.join("; ")}.`;
}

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
	announce = false,
	...terms
}: ForecastTerms & {
	/** Also tell screen readers when the numbers change (see `CalmAnnouncement`). */
	announce?: boolean;
}) {
	return (
		<>
			{announce ? <CalmAnnouncement text={spokenForecast(terms)} /> : null}
			<dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-4">
				{forecastRows(terms).map((row) => (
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

/**
 * The same forecast written as a sum, from the amount down to the profit, for
 * the narrow column beside the appointment form on wide screens. Changes are
 * told to screen readers as in `ForecastSummary`.
 *
 * Example: `<ForecastBill forecast={terms.preview} amountCents={28_000}
 * materialCents={3500} partnerName="Parceira A" hasInvoice … />`.
 */
export function ForecastBill({
	amountCents,
	materialCents,
	partnerName,
	...terms
}: ForecastTerms & {
	/** Null while what is typed is not an amount. */
	amountCents: Cents | null;
	materialCents: Cents | null;
	/** Who gets the transfer; null without a partner. */
	partnerName: string | null;
}) {
	const { forecast } = terms;
	const labels = rateLabels(terms);
	const lines = [
		{ label: "Valor", valueCents: amountCents },
		{ label: `(−) ${labels.tax}`, valueCents: forecast?.taxCents },
		{ label: `(−) ${labels.commission}`, valueCents: forecast?.commissionCents },
		{ label: "(−) Material", valueCents: materialCents },
	];
	const isPassedOn = partnerName !== null || materialCents !== 0;
	return (
		<>
			<CalmAnnouncement text={spokenForecast(terms)} />
			<dl className="flex flex-col gap-2 text-sm">
				{lines.map((line) => (
					<div key={line.label} className="flex items-baseline justify-between gap-3">
						<dt className="text-muted-foreground">{line.label}</dt>
						<dd className="font-medium whitespace-nowrap tabular-nums">
							{valueText(line.valueCents)}
						</dd>
					</div>
				))}
				<div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 border-t pt-3">
					<dt className="font-medium">Lucro previsto</dt>
					<dd className="text-xl font-semibold whitespace-nowrap tabular-nums">
						{valueText(forecast?.profitCents)}
					</dd>
				</div>
				{isPassedOn ? (
					<div className="mt-1 flex flex-wrap items-baseline gap-x-1 border-t pt-3">
						<dt className="min-w-0 wrap-anywhere text-muted-foreground">
							{partnerName === null
								? "Repasse sem parceiro"
								: `Repasse a ${partnerName}`}
							:
						</dt>
						<dd className="font-medium whitespace-nowrap tabular-nums">
							{valueText(forecast?.transferCents)}
						</dd>
					</div>
				) : null}
			</dl>
		</>
	);
}

function valueText(cents: Cents | null | undefined): string {
	return cents === undefined || cents === null ? "—" : formatBRL(cents);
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
