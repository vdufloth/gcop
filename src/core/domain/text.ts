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
