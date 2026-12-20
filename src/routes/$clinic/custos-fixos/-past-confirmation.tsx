import { useState } from "react";
import type { FixedCostChangeOutcome } from "../../../core/use-cases/fixed-costs.ts";
import { pastChangeText } from "./-cost-labels.ts";

type Asked = Extract<FixedCostChangeOutcome, { status: "confirm" }>;

export interface PastConfirmation {
	/** What the server said would change in past months; null before it asked. */
	asked: Asked | null;
	/** Send this with the save: true once the user saw the question. */
	confirmed: boolean;
	/** Takes the server's answer; true when it asked for the confirmation. */
	needs: (outcome: FixedCostChangeOutcome) => boolean;
	/** The form changed: the question no longer describes what will be sent. */
	reset: () => void;
}

/**
 * The second step of a fixed-cost change that reaches months already past:
 * the first save writes nothing and comes back with how many months change;
 * the dialog shows it (`PastMonthsWarning`) and the next save confirms.
 *
 * Example: `const past = usePastConfirmation();` … `if (past.needs(result.value))
 * return "stay";`.
 */
export function usePastConfirmation(): PastConfirmation {
	const [asked, setAsked] = useState<Asked | null>(null);

	function needs(outcome: FixedCostChangeOutcome): boolean {
		if (outcome.status !== "confirm") return false;
		setAsked(outcome);
		return true;
	}

	return { asked, confirmed: asked !== null, needs, reset: () => setAsked(null) };
}

/** Says how many past months the change reaches, and that saving again confirms it. */
export function PastMonthsWarning({
	asked,
	confirmLabel,
}: {
	asked: Asked | null;
	confirmLabel: string;
}) {
	if (asked === null) return null;
	return (
		<div
			role="alert"
			className="flex flex-col gap-1 rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm"
		>
			<p className="font-medium">Esta alteração muda meses já passados.</p>
			<p>{pastChangeText(asked)}</p>
			<p>Nada foi salvo ainda. Para confirmar, use “{confirmLabel}”.</p>
		</div>
	);
}
