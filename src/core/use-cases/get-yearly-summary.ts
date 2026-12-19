import { z } from "zod";
import { monthsOfYear } from "../domain/dates.ts";
import { totalFixedCosts } from "../domain/fixed-cost.ts";
import { type MonthlySummary, monthlySummary } from "../domain/summary.ts";
import type { Repositories } from "../ports/repositories.ts";
import type { ClinicContext } from "./context.ts";

export const getYearlySummaryInput = z.object({
	year: z.number().int().min(2000).max(2200),
});

/** The twelve monthly statements of a year. */
export async function getYearlySummary(
	repos: Pick<Repositories, "entries" | "receipts" | "fixedCosts">,
	context: ClinicContext,
	rawInput: z.input<typeof getYearlySummaryInput>,
): Promise<MonthlySummary[]> {
	const { year } = getYearlySummaryInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const from = `${year}-01-01`;
	const to = `${year}-12-31`;

	const [entries, receipts, fixedCosts] = await Promise.all([
		repos.entries.listWithReceived(clinicId, from, to),
		repos.receipts.listWithEntry(clinicId, from, to),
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
