/** The counter appears once the text reaches this share of its limit. */
const NEAR_LIMIT = 0.8;

/** What the counter under a limited field says, and whether the text is too long. */
export interface CharCount {
	text: string;
	over: boolean;
}

/**
 * The counter of a field with a character limit: nothing while the text is
 * well below it, "110 de 120 caracteres" near it, and a request to shorten
 * past it (the field does not cut what is typed or pasted; saving refuses).
 *
 * Example: `charCount(130, 120)` → `{ text: "130 de 120 caracteres: encurte o
 * texto em 10.", over: true }`.
 */
export function charCount(length: number, max: number): CharCount | null {
	if (length < max * NEAR_LIMIT) return null;
	const count = `${length} de ${max} caracteres`;
	if (length <= max) return { text: count, over: false };
	return { text: `${count}: encurte o texto em ${length - max}.`, over: true };
}
