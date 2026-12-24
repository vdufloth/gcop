import { counted } from "../text.ts";
import type { PlacePresence } from "./marks.ts";
import { isUpper, positionOf, type Tooth } from "./teeth.ts";

/*
 * When each tooth usually comes, by position from the midline. Only a starting
 * point for filling the chart: whoever sees the mouth corrects it. Deciduous
 * teeth in months, by the end of the usual range; permanent teeth in years, by
 * its start, which is also when the deciduous tooth of the place falls.
 * The third molar varies too much to be expected at any age.
 */
const DECIDUOUS_MONTHS = { upper: [12, 13, 22, 19, 33], lower: [10, 16, 23, 18, 31] };
const PERMANENT_YEARS = {
	upper: [7, 8, 11, 10, 10, 6, 12],
	lower: [6, 7, 9, 10, 11, 6, 11],
};

/** From this age on the usual mouth is the one with every permanent tooth. */
export const ALL_PERMANENT_MONTHS = 12 * 12;

/** Until this age some deciduous teeth may still be to come. */
export const ALL_DECIDUOUS_MONTHS = 36;

/** How a place, named by its permanent tooth, usually stands at an age. */
export function usualPresence(place: Tooth, ageMonths: number): PlacePresence {
	const arch = isUpper(place) ? "upper" : "lower";
	const index = positionOf(place) - 1;
	const years = PERMANENT_YEARS[arch][index];
	const permanent = years !== undefined && ageMonths >= years * 12;
	const months = DECIDUOUS_MONTHS[arch][index];
	const hasCome = months !== undefined && ageMonths >= months;
	return {
		deciduous: permanent ? "missing" : hasCome ? "present" : "unerupted",
		permanent: permanent ? "present" : "unerupted",
	};
}

/**
 * The age as the shortcut names it: months while the deciduous teeth come, then years.
 *
 * Example: `usualAgeText(76)` → `"6 anos"`; `usualAgeText(14)` → `"14 meses"`.
 */
export function usualAgeText(ageMonths: number): string {
	if (ageMonths < ALL_DECIDUOUS_MONTHS) return counted(ageMonths, "mês", "meses");
	return counted(Math.floor(ageMonths / 12), "ano", "anos");
}
