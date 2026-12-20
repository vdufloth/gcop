import { ZodError } from "zod";
import type { RowNote } from "../domain/spreadsheet/grid.ts";
import type { SpreadsheetPlan } from "../domain/spreadsheet/plan.ts";
import type { Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";

/* What the steps of one spreadsheet import share. */

/** How many records of each kind the import created (reused ones are not counted). */
export interface SpreadsheetCreated {
	partners: number;
	procedures: number;
	paymentMethods: number;
	patients: number;
	payers: number;
	appointments: number;
	contracts: number;
	receipts: number;
	followUps: number;
	fixedCosts: number;
	fixedCostMonths: number;
}

export function nothingCreated(): SpreadsheetCreated {
	return {
		partners: 0,
		procedures: 0,
		paymentMethods: 0,
		patients: 0,
		payers: 0,
		appointments: 0,
		contracts: 0,
		receipts: 0,
		followUps: 0,
		fixedCosts: 0,
		fixedCostMonths: 0,
	};
}

/** One import under way: always inside the import's single transaction. */
export interface SpreadsheetRun {
	/** The repositories of the open transaction. */
	tx: Repositories;
	/**
	 * The acting context with the tax rate of the workbook in place of the
	 * clinic's current one: entries freeze the rate 2026 was computed with.
	 */
	context: ClinicContext;
	plan: SpreadsheetPlan;
	/** What the use cases refused, by sheet and row. Any issue rolls everything back. */
	issues: RowNote[];
	created: SpreadsheetCreated;
}

/** The message of a refusal a person can act on; null for a real failure. */
function refusalMessage(error: unknown): string | null {
	if (error instanceof DomainError) return error.message;
	if (error instanceof ZodError) return error.issues[0]?.message ?? "linha inválida";
	return null;
}

/**
 * Runs the write of one row; a refusal by a use case (validation, inactive
 * record, another clinic's id) becomes an issue of that row and answers null,
 * so one run reports every refused row.
 *
 * Example: `await writingRow(run, { sheet: "Recebimentos", row: 12 }, () =>
 * registerReceipt(run.tx, run.context, input))`.
 */
export async function writingRow<Result>(
	run: SpreadsheetRun,
	origin: { sheet: string; row: number | null },
	write: () => Promise<Result>,
): Promise<Result | null> {
	try {
		return await write();
	} catch (error) {
		const message = refusalMessage(error);
		if (message === null) throw error;
		run.issues.push({ ...origin, message });
		return null;
	}
}
