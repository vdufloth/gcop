/**
 * A tooth by its FDI number: the first digit is the quadrant (1 to 4 for
 * permanent teeth, 5 to 8 for deciduous ones), the second counts from the
 * midline. Example: 75 is the lower left second deciduous molar.
 */
export type Tooth = number;

/** The parts of a crown; what they are called depends on the tooth. */
export const SURFACES = ["biting", "mesial", "distal", "buccal", "lingual"] as const;
export type Surface = (typeof SURFACES)[number];

const PERMANENT_COUNT = 8;
const DECIDUOUS_COUNT = 5;

const quadrantOf = (tooth: Tooth) => Math.floor(tooth / 10);

/** 1 to 8, counting from the midline. */
export const positionOf = (tooth: Tooth) => tooth % 10;

export const isDeciduous = (tooth: Tooth) => tooth > 50;
export const isUpper = (tooth: Tooth) => [1, 2, 5, 6].includes(quadrantOf(tooth));
/** The patient's left, which is on the right of the chart. */
export const isLeft = (tooth: Tooth) => [2, 3, 6, 7].includes(quadrantOf(tooth));

export function isTooth(value: number): value is Tooth {
	const quadrant = quadrantOf(value);
	const count = quadrant > 4 ? DECIDUOUS_COUNT : PERMANENT_COUNT;
	const position = positionOf(value);
	return (
		Number.isInteger(value) &&
		quadrant >= 1 &&
		quadrant <= 8 &&
		position >= 1 &&
		position <= count
	);
}

/** The permanent tooth of the same place: 75 → 35. */
export function permanentAt(tooth: Tooth): Tooth {
	return isDeciduous(tooth) ? tooth - 40 : tooth;
}

/** The deciduous tooth of the same place, null behind the fifth: 35 → 75, 36 → null. */
export function deciduousAt(tooth: Tooth): Tooth | null {
	if (isDeciduous(tooth)) return tooth;
	return positionOf(tooth) <= DECIDUOUS_COUNT ? tooth + 40 : null;
}

/** The places of the mouth, by their permanent tooth: 11 to 18, 21 to 28… */
export const PLACES: readonly Tooth[] = [1, 2, 3, 4].flatMap((quadrant) =>
	Array.from({ length: PERMANENT_COUNT }, (_, index) => quadrant * 10 + index + 1),
);

const SHARED_NAMES = ["Incisivo central", "Incisivo lateral", "Canino"];
const DECIDUOUS_NAMES = [...SHARED_NAMES, "Primeiro molar", "Segundo molar"];
const PERMANENT_NAMES = [
	...SHARED_NAMES,
	"Primeiro pré-molar",
	"Segundo pré-molar",
	"Primeiro molar",
	"Segundo molar",
	"Terceiro molar",
];

/** Example: `toothName(75)` → `"Segundo molar inferior esquerdo, decíduo"`. */
export function toothName(tooth: Tooth): string {
	const names = isDeciduous(tooth) ? DECIDUOUS_NAMES : PERMANENT_NAMES;
	const arch = isUpper(tooth) ? "superior" : "inferior";
	const side = isLeft(tooth) ? "esquerdo" : "direito";
	const set = isDeciduous(tooth) ? "decíduo" : "permanente";
	return `${names[positionOf(tooth) - 1]} ${arch} ${side}, ${set}`;
}

/** Front teeth bite with an edge ("Incisal"), the others with a face ("Oclusal"). */
export function surfaceName(tooth: Tooth, surface: Surface): string {
	const names: Record<Surface, string> = {
		biting: positionOf(tooth) <= 3 ? "Incisal" : "Oclusal",
		mesial: "Mesial",
		distal: "Distal",
		buccal: "Vestibular",
		lingual: isUpper(tooth) ? "Palatina" : "Lingual",
	};
	return names[surface];
}
