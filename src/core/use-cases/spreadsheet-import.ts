import { z } from "zod";
import "./zod-setup.ts";
import { formatPercent } from "../domain/money.ts";
import type { RowNote } from "../domain/spreadsheet/grid.ts";
import type { SpreadsheetPlan } from "../domain/spreadsheet/plan.ts";
import { planSpreadsheetImport } from "../domain/spreadsheet/plan-workbook.ts";
import type { Repositories } from "../ports/index.ts";
import type { ClinicContext } from "./context.ts";
import { ensureRegistry } from "./spreadsheet-registry.ts";
import {
	nothingCreated,
	type SpreadsheetCreated,
	type SpreadsheetRun,
} from "./spreadsheet-run.ts";
import {
	writeEntries,
	writeFixedCosts,
	writeFollowUps,
	writeReceipts,
} from "./spreadsheet-writes.ts";

/* Importing the closed 2026 workbook into a clinic (docs/ai/importacao-2026.md). */

const gridCell = z.object({
	value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
	formula: z.boolean(),
});
const sheetGrid = z.object({
	name: z.string({ error: "Aba sem nome." }),
	rows: z.array(z.array(gridCell)),
	table: z
		.object({ headerRow: z.number().int().min(1), lastRow: z.number().int().min(1) })
		.nullable(),
});

/** A workbook as plain rows (`SpreadsheetGrids`), from whatever read the file. */
export const spreadsheetWorkbook = z.object(
	{ date1904: z.boolean(), sheets: z.array(sheetGrid) },
	{ error: "Planilha inválida." },
);

/** How the rows are read; the same for an import and for its parity check. */
export const spreadsheetReading = {
	workbook: spreadsheetWorkbook,
	/** The procedure whose rows are contracts with a payer; absent: there is none. */
	contractProcedure: z
		.string({ error: "Procedimento de contrato inválido." })
		.trim()
		.nullish()
		.transform((value) => value || null),
	/** Leave rows without amount out instead of refusing the workbook. */
	skipWithoutAmount: z.boolean({ error: "Opção inválida." }).default(false),
};

export const importSpreadsheetInput = z.object({
	...spreadsheetReading,
	/** Import into a clinic that already has entries (rows already imported are not repeated). */
	allowExistingEntries: z.boolean({ error: "Opção inválida." }).default(false),
	/** Validate everything, write nothing. */
	dryRun: z.boolean({ error: "Opção inválida." }).default(false),
});

export type ImportSpreadsheetInput = z.input<typeof importSpreadsheetInput>;

/** How many rows of the workbook the plan holds, and how many it left out. */
export interface SpreadsheetRowCounts {
	patients: number;
	payers: number;
	appointments: number;
	contracts: number;
	receipts: number;
	followUps: number;
	fixedCosts: number;
	appointmentsWithoutAmount: number;
	receiptsWithoutAmount: number;
}

export interface SpreadsheetImportResult {
	/**
	 * "imported": everything was written; "validated": a dry run that would have
	 * been imported; "rejected": nothing was written, `issues` says why.
	 */
	status: "imported" | "validated" | "rejected";
	issues: RowNote[];
	warnings: RowNote[];
	/** What the workbook holds; null when it could not be planned. */
	rows: SpreadsheetRowCounts | null;
	/** What was (or, on a dry run, would be) created in the clinic. */
	created: SpreadsheetCreated | null;
}

function rowCounts(plan: SpreadsheetPlan): SpreadsheetRowCounts {
	const contracts = plan.entries.filter((entry) => entry.kind === "contract").length;
	return {
		patients: plan.patients.length,
		payers: plan.payers.length,
		appointments: plan.entries.length - contracts,
		contracts,
		receipts: plan.receipts.length,
		followUps: plan.followUps.length,
		fixedCosts: plan.fixedCosts.length,
		appointmentsWithoutAmount: plan.skippedAppointments.length,
		receiptsWithoutAmount: plan.skippedReceipts,
	};
}

/** The clinic's settings are left alone; a different one from the sheet's is worth knowing. */
function settingsWarnings(context: ClinicContext, plan: SpreadsheetPlan): RowNote[] {
	const { clinic } = context;
	const { taxRateBps, followUpAlertDays } = plan.parameters;
	const warnings: RowNote[] = [];
	if (clinic.taxRateBps !== taxRateBps) {
		warnings.push({
			sheet: null,
			row: null,
			message: `A alíquota da planilha (${formatPercent(taxRateBps)}) é diferente da configurada na clínica (${formatPercent(clinic.taxRateBps)}): os lançamentos importados ficam com a da planilha e a configuração não muda.`,
		});
	}
	if (clinic.followUpAlertDays !== followUpAlertDays) {
		warnings.push({
			sheet: null,
			row: null,
			message: `O alerta de retorno da planilha (${followUpAlertDays} dias) é diferente do configurado na clínica (${clinic.followUpAlertDays} dias): a configuração não muda.`,
		});
	}
	return warnings;
}

async function refuseExistingEntries(run: SpreadsheetRun): Promise<void> {
	const [existing] = await run.tx.entries.list(run.context.clinic.id, {
		order: "newest",
		limit: 1,
	});
	if (!existing) return;
	run.issues.push({
		sheet: null,
		row: null,
		message:
			"A clínica já tem lançamentos; a importação é para uma clínica sem nenhum.",
		code: "existing_entries",
	});
}

/** Ends the transaction without committing; `issues` or the dry run say why. */
class RolledBack extends Error {}

async function writePlan(
	run: SpreadsheetRun,
	allowExistingEntries: boolean,
): Promise<void> {
	if (!allowExistingEntries) await refuseExistingEntries(run);
	if (run.issues.length > 0) return;
	const registry = await ensureRegistry(run);
	const entryIds = await writeEntries(run, registry);
	await writeReceipts(run, registry, entryIds);
	await writeFollowUps(run, registry, entryIds);
	await writeFixedCosts(run);
}

/** Runs the whole write in one transaction; answers false when it was rolled back. */
async function inOneTransaction(
	repos: Pick<Repositories, "transaction">,
	work: (tx: Repositories) => Promise<boolean>,
): Promise<boolean> {
	try {
		await repos.transaction(async (tx) => {
			if (!(await work(tx))) throw new RolledBack();
		});
		return true;
	} catch (error) {
		if (error instanceof RolledBack) return false;
		throw error;
	}
}

/**
 * Imports the 2026 workbook into the clinic: registry names, entries (with the
 * workbook's tax and commission rates frozen on them), receipts, follow-ups
 * and fixed costs, all through the use cases the screens call.
 *
 * All or nothing, in one transaction: any refused row rolls everything back
 * and the result lists every issue by sheet and row. A dry run goes through
 * the same writes and rolls them back. A clinic that already has entries is
 * refused unless `allowExistingEntries`; ids derive from sheet and row, so
 * importing the same workbook again never duplicates.
 *
 * Example: `importSpreadsheet(repos, context, { workbook, contractProcedure:
 * "Contrato Exemplo", dryRun: true })` → `{ status: "validated", ... }`.
 */
export async function importSpreadsheet(
	repos: Pick<Repositories, "transaction">,
	context: ClinicContext,
	rawInput: unknown,
): Promise<SpreadsheetImportResult> {
	const input = importSpreadsheetInput.parse(rawInput);
	const { plan, issues, warnings } = planSpreadsheetImport(input.workbook, input);
	if (!plan) return { status: "rejected", issues, warnings, rows: null, created: null };
	const created = nothingCreated();
	const sheetTerms = { ...context.clinic, taxRateBps: plan.parameters.taxRateBps };
	const committed = await inOneTransaction(repos, async (tx) => {
		const run = {
			tx,
			context: { ...context, clinic: sheetTerms },
			plan,
			issues,
			created,
		};
		await writePlan(run, input.allowExistingEntries);
		return issues.length === 0 && !input.dryRun;
	});
	const status = issues.length > 0 ? "rejected" : committed ? "imported" : "validated";
	return {
		status,
		issues,
		warnings: [...settingsWarnings(context, plan), ...warnings],
		rows: rowCounts(plan),
		created: status === "rejected" ? null : created,
	};
}
