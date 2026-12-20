import {
	formatDate,
	formatMonth,
	type IsoDate,
} from "../../../../core/domain/dates.ts";
import type { EntryKind } from "../../../../core/domain/entry.ts";
import { formatBRL } from "../../../../core/domain/money.ts";
import type { PartnerReportView } from "../../../../core/use-cases/partner-reports.ts";

/**
 * Where a report line came from: an appointment or a contract, and its date.
 *
 * Example: `entryOrigin("contract", "2027-03-10")` → `"Contrato de 10/03/2027"`.
 */
export function entryOrigin(kind: EntryKind, date: IsoDate): string {
	const noun = kind === "contract" ? "Contrato" : "Atendimento";
	return `${noun} de ${formatDate(date)}`;
}

type Named = Pick<PartnerReportView, "partner" | "month">;

/**
 * The browser tab of a partner's report, which is also the name the browser
 * suggests for the saved PDF. No patient is ever named in it.
 *
 * Example: `reportTitle(report)` → `"Repasse – Parceira A – 2027-03"`.
 */
export function reportTitle(report: Named): string {
	return `Repasse – ${report.partner.name} – ${report.month}`;
}

/**
 * The line that runs on top of the printed pages after the first.
 *
 * Example: `reportRunningHead(report)` → `"Parceira A – março de 2027"`.
 */
export function reportRunningHead(report: Named): string {
	return `${report.partner.name} – ${formatMonth(report.month)}`;
}

type Totals = Pick<
	PartnerReportView,
	"partner" | "month" | "commissionTotalCents" | "materialTotalCents" | "totalCents"
>;

/**
 * The short text of "Compartilhar": the partner, the month and the three
 * totals. Patients are never in it.
 *
 * Example: `reportShareText(report)` → `"Repasse – Parceira A – março de 2027\n
 * Comissões: R$ 400,00\nMaterial: R$ 50,00\nTotal a receber: R$ 450,00"`.
 */
export function reportShareText(report: Totals): string {
	return [
		`Repasse – ${reportRunningHead(report)}`,
		`Comissões: ${formatBRL(report.commissionTotalCents)}`,
		`Material: ${formatBRL(report.materialTotalCents)}`,
		`Total a receber: ${formatBRL(report.totalCents)}`,
	].join("\n");
}

/**
 * A text as a CSS string literal, for `content:` in a style sheet built here.
 *
 * Example: `cssString("A;B")` → `"A\3b B"`, quotes included.
 */
export function cssString(text: string): string {
	const escaped = text.replace(
		/[^\p{L}\p{N} .,–\-()]/gu,
		(char) => `\\${(char.codePointAt(0) ?? 0).toString(16)} `,
	);
	return `"${escaped}"`;
}
