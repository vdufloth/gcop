import { formatDate, type IsoDate } from "./dates.ts";

/**
 * A second line that tells homonyms apart where patients are picked or
 * compared: the guardian's name, or else the birth date; null with neither.
 *
 * Example: `patientHint({ guardianName: null, birthDate: "2020-05-17" })` →
 * `"Nasc. 17/05/2020"`.
 */
export function patientHint(patient: {
	guardianName: string | null;
	birthDate: IsoDate | null;
}): string | null {
	if (patient.guardianName) return `Resp. ${patient.guardianName}`;
	if (patient.birthDate) return `Nasc. ${formatDate(patient.birthDate)}`;
	return null;
}
