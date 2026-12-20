import { counted } from "../../../core/domain/text.ts";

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
