import type { Concern } from "../core/domain/confirmation.ts";
import { formatDate } from "../core/domain/dates.ts";
import { formatBRL } from "../core/domain/money.ts";

/** What the save button says while the warnings on screen were already confirmed. */
export const SAVE_ANYWAY = "Salvar mesmo assim";

function overpaymentText(
	concern: Extract<Concern, { kind: "overpayment" }>,
	subject: "receipt" | "entry",
): { title: string; detail: string } {
	const excess = formatBRL(concern.excessCents);
	if (subject === "entry") {
		return {
			title: "O valor fica menor do que o já recebido.",
			detail: `O atendimento ficará com ${excess} pagos a mais.`,
		};
	}
	return {
		title: `O valor passa do saldo do atendimento (${formatBRL(concern.balanceCents)}).`,
		detail: `Serão ${excess} recebidos a mais.`,
	};
}

function textOf(
	concern: Concern,
	subject: "receipt" | "entry",
): { title: string; detail: string } {
	if (concern.kind === "overpayment") return overpaymentText(concern, subject);
	return {
		title: `A data ${formatDate(concern.date)} está a mais de um ano de hoje.`,
		detail: "Confira o ano.",
	};
}

/**
 * The warnings of the two-step confirmation (`core/domain/confirmation.ts`):
 * what is unusual about what is being saved and how to go on.
 *
 * Example: `<ConcernWarnings concerns={receiptConcerns(...)} subject="receipt" />`.
 */
export function ConcernWarnings({
	concerns,
	subject,
}: {
	concerns: Concern[];
	/** Whether the amount in question is a receipt's or the entry's own. */
	subject: "receipt" | "entry";
}) {
	if (concerns.length === 0) return null;
	return (
		<div role="alert" className="rounded-md border border-amber-500/50 p-3 text-sm">
			{concerns.map((concern) => {
				const { title, detail } = textOf(concern, subject);
				return (
					<p key={concern.kind} className="mb-1">
						<span className="font-medium">{title}</span>{" "}
						<span className="text-muted-foreground">{detail}</span>
					</p>
				);
			})}
			<p className="text-muted-foreground">
				Se for isso mesmo, confirme em “{SAVE_ANYWAY}”.
			</p>
		</div>
	);
}
