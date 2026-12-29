import { formatDate, type IsoDate } from "../../../../core/domain/dates.ts";
import { GUARDIAN_LABELS } from "../../../../core/domain/guardian.ts";
import type { Respondent } from "../../../../core/ports/index.ts";
import type { Completion } from "../../../../core/use-cases/health-forms.ts";

/**
 * Who answered a form, with the relationship.
 *
 * Example: `respondentText({ name: "Mãe Teste", relationship: "mother" })` →
 * `"Mãe Teste (mãe)"`.
 */
export function respondentText({
	name,
	relationship,
}: Pick<Respondent, "name" | "relationship">): string {
	const who = name ?? "pessoa não informada";
	return relationship ? `${who} (${GUARDIAN_LABELS[relationship].toLowerCase()})` : who;
}

/**
 * When a form was completed; the day is said only when it is not the form's own
 * (a paper typed in later).
 *
 * Example: `completionText({ date: "2027-03-15", time: "14:05" }, "2027-03-15")` →
 * `"às 14:05"`.
 */
export function completionText({ date, time }: Completion, formDate: IsoDate): string {
	return date === formDate ? `às ${time}` : `em ${formatDate(date)} às ${time}`;
}

/** What became of the signed paper of a completed form. */
export function archivedText(archivedOn: IsoDate | null): string {
	return archivedOn
		? `Assinada e arquivada em ${formatDate(archivedOn)}`
		: "Papel assinado ainda não arquivado";
}
