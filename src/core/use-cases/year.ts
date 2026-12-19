import { z } from "zod";
import type { ClinicContext } from "./context.ts";

/**
 * The year of a yearly screen (fixed costs, statement); absent means the
 * clinic's current year. Same range as the month pickers.
 *
 * Example: `z.object({ year: optionalYear }).parse({ year: 2027 })`.
 */
export const optionalYear = z
	.number({ error: "Ano inválido." })
	.int("Ano inválido.")
	.min(2000, "Ano inválido.")
	.max(2099, "Ano inválido.")
	.optional();

/**
 * The clinic's current year, in its own time zone.
 *
 * Example: `currentYear(context)` → `2027` when `context.today` is "2027-03-15".
 */
export function currentYear(context: ClinicContext): number {
	return Number(context.today.slice(0, 4));
}
