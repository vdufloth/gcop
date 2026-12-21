import { z } from "zod";
import "./zod-setup.ts";
import { isKnownYear, yearOf } from "../domain/dates.ts";
import type { ClinicContext } from "./context.ts";

/**
 * A year of a yearly screen, within the years the app works with
 * (`FIRST_YEAR`..`LAST_YEAR`, the same range the pickers offer).
 *
 * Example: `knownYear.parse(2027)` → `2027`; `knownYear.parse(2100)` throws.
 */
export const knownYear = z
	.number({ error: "Ano inválido." })
	.refine(isKnownYear, "Ano inválido.");

/**
 * The year of a yearly screen (fixed costs, statement); absent means the
 * clinic's current year. Same range as the month pickers.
 *
 * Example: `z.object({ year: optionalYear }).parse({ year: 2027 })`.
 */
export const optionalYear = knownYear.optional();

/**
 * The clinic's current year, in its own time zone.
 *
 * Example: `currentYear(context)` → `2027` when `context.today` is "2027-03-15".
 */
export function currentYear(context: ClinicContext): number {
	return yearOf(context.today);
}
