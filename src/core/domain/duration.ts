/**
 * Contracted time of a contract entry. Stored as whole minutes; typed and
 * shown as hours in pt-BR ("20", "1,5").
 */

/** The longest contracted time accepted: every hour of a 31-day month. */
export const MAX_DURATION_MINUTES = 24 * 60 * 31;

/** "1:30" → 90; null when it is not hours and minutes. */
function parseClock(cleaned: string): number | null {
	const match = /^(\d+):([0-5]\d)$/.exec(cleaned);
	return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** "1,5" → 90; null when it is not a decimal number of hours. */
function parseDecimalHours(cleaned: string): number | null {
	const decimal = cleaned.replace(",", ".");
	if (!/^\d+(\.\d{1,2})?$/.test(decimal)) return null;
	return Math.round(Number(decimal) * 60);
}

/**
 * Parses hours such as "20", "1,5" or "1:30" into minutes; null when it is not
 * a positive duration of at most `MAX_DURATION_MINUTES`.
 *
 * Example: `parseHours("1:30")` → `90`.
 */
export function parseHours(input: string): number | null {
	const cleaned = input.replace(/[h\s]/gi, "");
	const minutes = cleaned.includes(":")
		? parseClock(cleaned)
		: parseDecimalHours(cleaned);
	if (minutes === null || minutes <= 0 || minutes > MAX_DURATION_MINUTES) return null;
	return minutes;
}

/** Minutes as the text an hours field shows: 90 → "1,5". */
export function hoursInputValue(minutes: number): string {
	return String(Math.round((minutes / 60) * 100) / 100).replace(".", ",");
}

/** 1200 → "20 h", 90 → "1,5 h", for display. */
export function formatHours(minutes: number): string {
	return `${hoursInputValue(minutes)} h`;
}
