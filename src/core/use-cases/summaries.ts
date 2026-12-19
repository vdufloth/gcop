import { z } from "zod";
import { firstDayOf, lastDayOf, monthsOfYear } from "../domain/dates.ts";
import { totalFixedCosts } from "../domain/fixed-cost.ts";
import { type MonthlySummary, monthlySummary } from "../domain/summary.ts";
import type { Repositories } from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { currentMonth, optionalMonth } from "./shared.ts";

type Repos = Pick<Repositories, "entries" | "receipts" | "fixedCosts">;

export const getMonthlySummaryInput = z.object({ month: optionalMonth }).default({});
export const getYearlySummaryInput = z.object({
	year: z
		.number({ error: "Ano inválido." })
		.int("Ano inválido.")
		.min(2000, "Ano inválido.")
		.max(2200, "Ano inválido."),
});

export type GetMonthlySummaryInput = z.input<typeof getMonthlySummaryInput>;
export type GetYearlySummaryInput = z.input<typeof getYearlySummaryInput>;

/**
 * The statement of one month (default: the clinic's current month), reading
 * only that month's entries and receipts. Realized figures come from the terms
 * frozen on each receipt, so editing an entry never changes a past month.
 *
 * Example: `getMonthlySummary(repos, context, { month: "2027-03" })`.
 */
export async function getMonthlySummary(
	repos: Repos,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<MonthlySummary> {
	const month = getMonthlySummaryInput.parse(rawInput).month ?? currentMonth(context);
	const clinicId = context.clinic.id;
	const from = firstDayOf(month);
	const to = lastDayOf(month);

	const [entries, receipts, fixedCosts] = await Promise.all([
		repos.entries.list(clinicId, { from, to, order: "oldest" }),
		repos.receipts.list(clinicId, { from, to }),
		repos.fixedCosts.list(clinicId),
	]);

	return monthlySummary({
		month,
		entries,
		receipts,
		fixedCostsCents: totalFixedCosts(fixedCosts, month),
	});
}

/** The twelve monthly statements of a year. */
export async function getYearlySummary(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<MonthlySummary[]> {
	const { year } = getYearlySummaryInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const from = `${year}-01-01`;
	const to = `${year}-12-31`;

	const [entries, receipts, fixedCosts] = await Promise.all([
		repos.entries.list(clinicId, { from, to, order: "oldest" }),
		repos.receipts.list(clinicId, { from, to }),
		repos.fixedCosts.list(clinicId),
	]);

	return monthsOfYear(year).map((month) =>
		monthlySummary({
			month,
			entries,
			receipts,
			fixedCostsCents: totalFixedCosts(fixedCosts, month),
		}),
	);
}
