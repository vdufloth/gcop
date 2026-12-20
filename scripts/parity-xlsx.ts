/**
 * Compares what the system computes for the imported year with what the
 * workbook itself computed (docs/ai/importacao-2026.md). Run it right after
 * the import, with the same options. Writes nothing.
 *
 *   node scripts/parity-xlsx.ts --file <planilha.xlsx> --clinic <slug>
 *     [--contract-procedure "<procedimento>"] [--skip-without-amount]
 *
 * Prints differences only (never a total) and exits with 1 when one of them
 * has no known cause.
 */
import { parseArgs } from "node:util";
import { checkSpreadsheetParity } from "../src/core/use-cases/spreadsheet-parity.ts";
import {
	parityHolds,
	parityReportLines,
} from "../src/core/use-cases/spreadsheet-report.ts";
import {
	openSpreadsheetCommand,
	runCommand,
	SPREADSHEET_OPTIONS,
} from "./spreadsheet-cli.ts";

const USAGE =
	'Usage: node scripts/parity-xlsx.ts --file <planilha.xlsx> --clinic <slug> [--contract-procedure "<procedimento>"] [--skip-without-amount]';

const { values } = parseArgs({ options: SPREADSHEET_OPTIONS });
const { file, clinic } = values;
if (!file || !clinic) {
	console.error(USAGE);
	process.exit(1);
}

await runCommand(async () => {
	const { repos, context, workbook } = await openSpreadsheetCommand({ file, clinic });
	const result = await checkSpreadsheetParity(repos, context, {
		workbook,
		contractProcedure: values["contract-procedure"],
		skipWithoutAmount: values["skip-without-amount"],
	});
	console.log(parityReportLines(result).join("\n"));
	return parityHolds(result) ? 0 : 1;
});
