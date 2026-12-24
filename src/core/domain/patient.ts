import { formatDate, type IsoDate } from "./dates.ts";
import { counted } from "./text.ts";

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

/** Whole months from `birthDate` to `today` (a month counts once its day comes). */
export function monthsOld(birthDate: IsoDate, today: IsoDate): number {
	const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number) as [
		number,
		number,
		number,
	];
	const [year, month, day] = today.split("-").map(Number) as [number, number, number];
	const months = (year - birthYear) * 12 + (month - birthMonth);
	return day < birthDay ? months - 1 : months;
}

/**
 * The age of a patient on `today`, as the lists show it: whole years, or whole
 * months before the first birthday. Null when the birth date is unknown or
 * comes after `today`.
 *
 * Example: `ageText("2020-05-17", "2027-03-15")` → `"6 anos"`;
 * `ageText("2026-07-01", "2027-03-15")` → `"8 meses"`.
 */
export function ageText(birthDate: IsoDate | null, today: IsoDate): string | null {
	if (birthDate === null || birthDate > today) return null;
	const months = monthsOld(birthDate, today);
	if (months < 12) return counted(months, "mês", "meses");
	return counted(Math.floor(months / 12), "ano", "anos");
}
