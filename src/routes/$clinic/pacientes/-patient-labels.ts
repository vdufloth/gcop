import { formatDate, type IsoDate } from "../../../core/domain/dates.ts";
import { formatPhone } from "../../../core/domain/phone.ts";
import { counted } from "../../../core/domain/text.ts";

/**
 * The second line of a patient in the list: guardian, phone and birth date,
 * whichever are known. The birth date tells apart two patients of the same
 * name (and the same guardian). Null with none of them.
 *
 * Example: `patientListDetails({ guardianName: "Responsável Teste",
 * guardianPhone: null, birthDate: "2020-05-17" })` → `"Responsável Teste ·
 * Nasc. 17/05/2020"`.
 */
export function patientListDetails(patient: {
	guardianName: string | null;
	guardianPhone: string | null;
	birthDate: IsoDate | null;
}): string | null {
	const parts = [
		patient.guardianName,
		patient.guardianPhone && formatPhone(patient.guardianPhone),
		patient.birthDate && `Nasc. ${formatDate(patient.birthDate)}`,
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
