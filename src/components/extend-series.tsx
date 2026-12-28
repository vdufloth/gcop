import { useState } from "react";
import { formatMonth, type YearMonth } from "../core/domain/dates.ts";
import { counted } from "../core/domain/text.ts";
import type { MissingRecurring } from "../core/use-cases/expense-series.ts";
import { extendExpenses } from "../server/expense-series.functions.ts";
import { Button } from "./ui/button.tsx";
import { useOneTap } from "./use-one-tap.ts";

function explanation({ extendTo, limit }: MissingRecurring, period: string): string {
	const incomplete = `a previsão ${period} está incompleta`;
	if (limit === null) {
		const until = extendTo === null ? "" : ` até ${formatMonth(extendTo)}`;
		return `Há despesas que se repetem todo mês ainda não geradas${until}: ${incomplete}.`;
	}
	const reach = `As despesas que se repetem todo mês só podem ser geradas até ${formatMonth(limit)}`;
	return extendTo === null
		? `${reach}: ${incomplete}.`
		: `${reach}. Gere até lá; os meses seguintes continuarão sem elas.`;
}

/**
 * Warns that recurring expenses are missing from the year or month shown, with
 * one button that generates them. Past the last month the app generates to, it
 * says so. Nothing is written until the button is pressed.
 *
 * Example: `<ExtendSeries clinic={clinic} missing={statement.missingRecurring} period="deste ano" />`.
 */
export function ExtendSeries({
	clinic,
	missing,
	period,
}: {
	clinic: string;
	missing: MissingRecurring | null;
	period: "deste ano" | "deste mês";
}) {
	const save = useOneTap();
	const [busy, setBusy] = useState(false);
	if (missing === null) return null;
	const { extendTo } = missing;

	async function extend(until: YearMonth) {
		if (busy) return;
		setBusy(true);
		await save(
			() => extendExpenses({ data: { clinicSlug: clinic, input: { until } } }),
			({ created }) => `${counted(created, "despesa gerada", "despesas geradas")}.`,
		);
		setBusy(false);
	}

	return (
		<div
			role="note"
			className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 text-sm"
		>
			{/* The basis sends the button to its own line when the text would be squeezed. */}
			<p className="min-w-0 flex-1 basis-60">{explanation(missing, period)}</p>
			{extendTo === null ? null : (
				<Button
					size="sm"
					variant="outline"
					// Not `disabled`: it would drop the focus, which is on it.
					aria-disabled={busy}
					className="aria-disabled:opacity-50"
					onClick={() => void extend(extendTo)}
				>
					{busy ? "Gerando…" : `Gerar até ${formatMonth(extendTo)}`}
				</Button>
			)}
		</div>
	);
}
