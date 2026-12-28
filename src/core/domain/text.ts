/**
 * The longest texts the app keeps, in characters: names (patients, partners,
 * procedures, the clinic, a fixed cost's description), free texts (notes, an
 * appointment's description), a fixed cost's category, a house number, an e-mail
 * address, an identity document (RG) and an answer of the health form. The forms count against them (`components/limited-field.tsx`).
 */
export const TEXT_LIMITS = {
	name: 120,
	text: 2000,
	category: 60,
	addressNumber: 20,
	email: 254,
	identityDocument: 30,
	answer: 500,
	clinicalNote: 5000,
	invoiceNumber: 30,
} as const;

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
 * The two letters that stand for a user in the account menu: the first of the
 * first name and of the last one; a single name gives one letter.
 *
 * Example: `avatarInitials("Usuária de Teste")` → `"UT"`.
 */
export function avatarInitials(name: string): string {
	const words = name.trim().split(/\s+/);
	const ends = words.length > 1 ? [words[0], words.at(-1)] : words;
	return ends.map((word) => [...(word ?? "")][0]?.toUpperCase() ?? "").join("");
}

/**
 * A count with its noun in the right number, as Portuguese writes it: only 1
 * is singular ("0 atendimentos", "1 atendimento", "2 atendimentos").
 *
 * Example: `counted(2, "recebimento", "recebimentos")` → `"2 recebimentos"`.
 */
export function counted(count: number, singular: string, plural: string): string {
	return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * The start of a long text on one line, cut between words.
 *
 * Example: `excerpt("Restauração do 75.\nBoa colaboração.", 20)` → `"Restauração do 75.…"`.
 */
export function excerpt(text: string, limit = 80): string {
	const line = text.trim().replace(/\s+/g, " ");
	if (line.length <= limit) return line;
	const start = line.slice(0, limit + 1);
	const lastSpace = start.lastIndexOf(" ");
	const cut =
		lastSpace > 0 ? start.slice(0, lastSpace) : [...line].slice(0, limit).join("");
	return `${cut}…`;
}
