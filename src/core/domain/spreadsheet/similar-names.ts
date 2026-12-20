/*
 * Names that are probably the same person typed two ways ("Paciente Teste" and
 * "Paciente Testi", or "Paciente" and "Paciente Teste"). The import keeps them
 * apart and says where they are, so a person can decide.
 */

/** A name as the import compares it: already normalized with `searchKey`. */
export interface KeyedName {
	key: string;
}

/** Edits (insert, delete, swap one letter) that turn `a` into `b`. */
export function editDistance(a: string, b: string): number {
	let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
	for (let i = 1; i <= a.length; i++) {
		const current = [i];
		for (let j = 1; j <= b.length; j++) {
			const swap = (previous[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1);
			current[j] = Math.min(
				(previous[j] as number) + 1,
				(current[j - 1] as number) + 1,
				swap,
			);
		}
		previous = current;
	}
	return previous[b.length] as number;
}

/** Short names differ by one letter all the time; longer ones rarely by two. */
function allowedEdits(length: number): number {
	if (length < 5) return 0;
	return length < 10 ? 1 : 2;
}

/**
 * Whether two different normalized names look like one person: one is the
 * other plus more words, or they differ by a letter or two.
 *
 * Example: `looksLikeSameName("paciente", "paciente teste")` → `true`.
 */
export function looksLikeSameName(a: string, b: string): boolean {
	if (a === b) return false;
	const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
	if (longer.startsWith(`${shorter} `)) return true;
	return editDistance(a, b) <= allowedEdits(shorter.length);
}

/**
 * Every pair of names that look alike, each pair once, in the order given.
 *
 * Example: `similarNames(patients)` → `[[first, second]]`.
 */
export function similarNames<Name extends KeyedName>(
	names: readonly Name[],
): [Name, Name][] {
	const pairs: [Name, Name][] = [];
	names.forEach((first, index) => {
		for (const second of names.slice(index + 1)) {
			if (looksLikeSameName(first.key, second.key)) pairs.push([first, second]);
		}
	});
	return pairs;
}
