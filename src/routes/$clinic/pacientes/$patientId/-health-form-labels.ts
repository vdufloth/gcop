import { formatDate, type IsoDate } from "../../../../core/domain/dates.ts";
import { GUARDIAN_LABELS } from "../../../../core/domain/guardian.ts";
import type { Respondent } from "../../../../core/ports/index.ts";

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

/** What became of the signed paper of a completed form. */
export function archivedText(archivedOn: IsoDate | null): string {
	return archivedOn
		? `Assinada e arquivada em ${formatDate(archivedOn)}`
		: "Papel assinado ainda não arquivado";
}
