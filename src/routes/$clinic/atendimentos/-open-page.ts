import { OPEN_APPOINTMENTS_MAX } from "../../../core/use-cases/appointments.ts";

/** How many appointments the "Em aberto" view lists at first, and how many each "ver mais" adds. */
export const OPEN_PAGE = 50;

/**
 * How many appointments to list, from `?show=`: a multiple of the page within what
 * the server accepts; anything else is the first page.
 *
 * Example: `shownCount({ show: "100" })` → `100`; `shownCount({ show: "x" })` → `50`.
 */
export function shownCount(search: Record<string, unknown>): number {
	const asked = Number(search.show);
	if (!Number.isInteger(asked) || asked < OPEN_PAGE) return OPEN_PAGE;
	return Math.min(asked - (asked % OPEN_PAGE), OPEN_APPOINTMENTS_MAX);
}
