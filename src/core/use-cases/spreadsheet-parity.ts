import { z } from "zod";
import "./zod-setup.ts";
import {
	firstDayOf,
	lastDayOf,
	monthOf,
	monthsOfYear,
	type YearMonth,
} from "../domain/dates.ts";
import type { RowNote } from "../domain/spreadsheet/grid.ts";
import {
	compareWithSpreadsheet,
	type ParityReport,
	type SystemFigures,
} from "../domain/spreadsheet/parity.ts";
import type { SpreadsheetPlan } from "../domain/spreadsheet/plan.ts";
import { planSpreadsheetImport } from "../domain/spreadsheet/plan-workbook.ts";
import type { Repositories } from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { spreadsheetReading } from "./spreadsheet-import.ts";
import { getYearlyStatement } from "./summaries.ts";

/* The parity check of an imported workbook (docs/ai/importacao-2026.md). */

export const checkSpreadsheetParityInput = z.object(spreadsheetReading);
export type CheckSpreadsheetParityInput = z.input<typeof checkSpreadsheetParityInput>;

export type SpreadsheetParityResult =
	| { status: "compared"; year: number; report: ParityReport }
	/** The workbook, or its computed sheets, could not be read. */
	| { status: "rejected"; issues: RowNote[] };

type ParityRepos = Pick<
	Repositories,
	"entries" | "receipts" | "expenses" | "chartOfAccounts" | "partners" | "followUps"
>;

function countByMonth(dates: Iterable<string>): Map<YearMonth, number> {
	const counts = new Map<YearMonth, number>();
	for (const date of dates) {
		const month = monthOf(date);
		counts.set(month, (counts.get(month) ?? 0) + 1);
	}
	return counts;
}

async function systemFigures(
	repos: ParityRepos,
	context: ClinicContext,
	plan: SpreadsheetPlan,
): Promise<SystemFigures> {
	const clinicId = context.clinic.id;
	const { year } = plan.parameters;
	const months = monthsOfYear(year);
	const period = {
		from: firstDayOf(months[0] as YearMonth),
		to: lastDayOf(months[11] as YearMonth),
	};
	const [statement, partners, receipts, followUps] = await Promise.all([
		getYearlyStatement(repos, context, { year }),
		repos.partners.list(clinicId),
		repos.receipts.listForStatement(clinicId, period),
		repos.followUps.list(clinicId, { order: "created" }),
	]);
	return {
		months: statement.months,
		partners,
		receipts,
		skippedRows: countByMonth(plan.skippedAppointments.map((row) => `${row.month}-01`)),
		followUps,
	};
}

/**
 * Compares what the system computes for the workbook's year with what the
 * workbook's own formulas computed (its cached results): monthly summary,
 * transfers per partner, fixed costs (now expenses) and follow-up counts. It reads the clinic
 * as it is, so it is meant to run right after `importSpreadsheet`, with the
 * same options. Writes nothing.
 *
 * Example: `checkSpreadsheetParity(repos, context, { workbook })` →
 * `{ status: "compared", year: 2026, report: { compared, differences } }`.
 */
export async function checkSpreadsheetParity(
	repos: ParityRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<SpreadsheetParityResult> {
	const input = checkSpreadsheetParityInput.parse(rawInput);
	const { plan, issues } = planSpreadsheetImport(input.workbook, input);
	if (!plan) return { status: "rejected", issues };
	if (!plan.expectation) return { status: "rejected", issues: plan.expectationIssues };
	const system = await systemFigures(repos, context, plan);
	return {
		status: "compared",
		year: plan.parameters.year,
		report: compareWithSpreadsheet(plan.expectation, system),
	};
}
