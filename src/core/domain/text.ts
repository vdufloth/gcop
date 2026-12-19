/**
 * Normalized form of a name, for search and duplicate checks: lowercase, no
 * accents, punctuation turned into single spaces. "  João d'Ávila " → "joao d avila".
 *
 * Done in the application (not with database collations) so it behaves the
 * same on any database.
 */
export function searchKey(text: string): string {
	return text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, " ")
		.trim();
}

const nameOrder = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

/**
 * Orders names as a Brazilian reader expects: accents and case do not matter
 * ("Ágata" comes before "Bruno", not after "Zeca").
 *
 * Example: `names.sort(compareNames)`.
 */
export function compareNames(a: string, b: string): number {
	return nameOrder.compare(a, b);
}
