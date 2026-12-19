/**
 * Contracted time of a contract entry. Stored as whole minutes; typed and
 * shown as hours in pt-BR ("20", "1,5").
 */

/** Parses hours such as "20" or "1,5" into minutes; null when it is not a positive duration. */
export function parseHours(input: string): number | null {
	const cleaned = input.replace(/[h\s]/gi, "").replace(",", ".");
	if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
	const minutes = Math.round(Number(cleaned) * 60);
	return minutes > 0 ? minutes : null;
}

/** Minutes as the text an hours field shows: 90 → "1,5". */
export function hoursInputValue(minutes: number): string {
	return String(Math.round((minutes / 60) * 100) / 100).replace(".", ",");
}

/** 1200 → "20 h", 90 → "1,5 h", for display. */
export function formatHours(minutes: number): string {
	return `${hoursInputValue(minutes)} h`;
}
