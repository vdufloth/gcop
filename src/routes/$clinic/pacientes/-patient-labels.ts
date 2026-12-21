import { formatDate, type IsoDate } from "../../../core/domain/dates.ts";
import { dueText } from "../../../core/domain/follow-up.ts";
import { ageText } from "../../../core/domain/patient.ts";
import { formatPhone } from "../../../core/domain/phone.ts";
import { counted } from "../../../core/domain/text.ts";
import type { NextFollowUpView } from "../../../core/use-cases/patients.ts";

/** No-break space: "Nasc. 17/05/2020" never splits across two lines. */
const NBSP = "\u00a0";

/**
 * The second line of a patient's card: guardian, phone and birth date with the
 * age, whichever are known. The birth date tells apart two patients of the
 * same name (and the same guardian). Null with none of them.
 *
 * Example: `patientListDetails({ guardianName: "Responsável Teste",
 * guardianPhone: null, birthDate: "2020-05-17" }, "2027-03-15")` →
 * `"Responsável Teste · Nasc. 17/05/2020 (6 anos)"` (no-break spaces inside
 * the birth date part).
 */
export function patientListDetails(
	patient: {
		guardianName: string | null;
		guardianPhone: string | null;
		birthDate: IsoDate | null;
	},
	today: IsoDate,
): string | null {
	const born = birthText(patient.birthDate, today);
	const parts = [
		patient.guardianName,
		patient.guardianPhone && formatPhone(patient.guardianPhone),
		born && `Nasc.${NBSP}${born.replaceAll(" ", NBSP)}`,
	].filter((part): part is string => Boolean(part));
	return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * What the toast says after the patient was deactivated or reactivated.
 *
 * Example: `toggledMessage(false, 2)` → `"Paciente desativado. 2 retornos
 * marcados como “Desistiu”."`.
 */
export function toggledMessage(active: boolean, closedFollowUps: number): string {
	if (active) return "Paciente reativado.";
	if (closedFollowUps === 0) return "Paciente desativado.";
	const closed = counted(closedFollowUps, "retorno marcado", "retornos marcados");
	return `Paciente desativado. ${closed} como “Desistiu”.`;
}

/**
 * The birth date with the age on `today`; null when unknown.
 *
 * Example: `birthText("2020-05-17", "2027-03-15")` → `"17/05/2020 (6 anos)"`.
 */
export function birthText(birthDate: IsoDate | null, today: IsoDate): string | null {
	if (birthDate === null) return null;
	const age = ageText(birthDate, today);
	return age ? `${formatDate(birthDate)} (${age})` : formatDate(birthDate);
}

/**
 * When the patient is expected back, in two parts: the earliest open
 * follow-up's date ("Sem data" while none has a date) and how far it is when
 * overdue or near (else null). Null without an open follow-up.
 *
 * Example: `nextFollowUpParts({ dueDate: "2027-03-12", urgency: "overdue",
 * daysRemaining: -3 })` → `{ date: "12/03/2027", when: "atrasado há 3 dias" }`.
 */
export function nextFollowUpParts(
	next: NextFollowUpView | null,
): { date: string; when: string | null } | null {
	if (next === null) return null;
	if (next.dueDate === null || next.daysRemaining === null) {
		return { date: "Sem data", when: null };
	}
	const near = next.urgency === "overdue" || next.urgency === "upcoming";
	return {
		date: formatDate(next.dueDate),
		when: near ? dueText(next.daysRemaining) : null,
	};
}

/**
 * When the patient is expected back, on one line: the earliest open
 * follow-up's date, with how far it is when overdue or near ("Sem data" while
 * none has a date). Null without an open follow-up.
 *
 * Example: `nextFollowUpText({ dueDate: "2027-03-12", urgency: "overdue",
 * daysRemaining: -3 })` → `"12/03/2027 · atrasado há 3 dias"`.
 */
export function nextFollowUpText(next: NextFollowUpView | null): string | null {
	const parts = nextFollowUpParts(next);
	if (parts === null) return null;
	return parts.when ? `${parts.date} · ${parts.when}` : parts.date;
}
