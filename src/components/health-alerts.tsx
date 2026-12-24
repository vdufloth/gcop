import { TriangleAlert } from "lucide-react";
import { formatDate } from "../core/domain/dates.ts";
import type { HealthWarnings } from "../core/use-cases/health-forms.ts";

/**
 * What the patient's latest completed health form warns about, on top of the
 * screens where the patient is seen. A question left without an answer is said:
 * no alert must never read as "no allergy" when nobody answered about it.
 * Without a completed form nothing shows, since nobody asked yet.
 *
 * Example: `<HealthAlerts warnings={health.warnings} />`.
 */
export function HealthAlerts({ warnings }: { warnings: HealthWarnings | null }) {
	if (warnings === null) return null;
	const source = `ficha de ${formatDate(warnings.formDate)}`;
	const { alerts, unanswered } = warnings;
	if (alerts.length === 0 && unanswered.length === 0) {
		return (
			<p className="mb-4 text-sm text-muted-foreground">
				Sem alertas de saúde na {source}.
			</p>
		);
	}
	const missing =
		unanswered.length > 0 ? `Não respondido: ${unanswered.join(", ")}` : "";
	if (alerts.length === 0) {
		return (
			<p className="mb-4 rounded-lg border bg-status-open px-4 py-3 text-sm wrap-anywhere text-status-open-foreground">
				<strong className="font-semibold">{missing}</strong> (na {source}).
			</p>
		);
	}
	return (
		<section
			aria-label="Alertas de saúde"
			className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3"
		>
			<h2 className="flex items-center gap-2 font-semibold text-destructive">
				<TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
				Alertas
			</h2>
			<ul className="contents">
				{alerts.map((alert) => (
					<li
						key={alert}
						className="max-w-full rounded-full border border-destructive/40 bg-background px-3 py-0.5 text-sm font-medium wrap-anywhere text-destructive"
					>
						{alert}
					</li>
				))}
			</ul>
			<span className="text-sm text-muted-foreground">da {source}</span>
			{missing ? <p className="w-full text-sm wrap-anywhere">{missing}.</p> : null}
		</section>
	);
}
