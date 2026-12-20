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

/**
 * A count with its noun in the right number, as Portuguese writes it: only 1
 * is singular ("0 lançamentos", "1 lançamento", "2 lançamentos").
 *
 * Example: `counted(2, "recebimento", "recebimentos")` → `"2 recebimentos"`.
 */
export function counted(count: number, singular: string, plural: string): string {
	return `${count} ${count === 1 ? singular : plural}`;
}
