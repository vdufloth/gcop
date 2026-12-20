/**
 * Imports the closed 2026 workbook into a clinic (docs/ai/importacao-2026.md).
 *
 *   node scripts/import-xlsx.ts --file <planilha.xlsx> --clinic <slug>
 *     [--contract-procedure "<procedimento>"] [--skip-without-amount]
 *     [--allow-existing-entries] [--dry-run]
 *
 * The file is read where it is and never copied. The output names sheets and
 * row numbers only: no patient, no amount.
 */
import { parseArgs } from "node:util";
import { importSpreadsheet } from "../src/core/use-cases/spreadsheet-import.ts";
import { importReportLines } from "../src/core/use-cases/spreadsheet-report.ts";
import {
	openSpreadsheetCommand,
	runCommand,
	SPREADSHEET_OPTIONS,
} from "./spreadsheet-cli.ts";

const USAGE =
	'Usage: node scripts/import-xlsx.ts --file <planilha.xlsx> --clinic <slug> [--contract-procedure "<procedimento>"] [--skip-without-amount] [--allow-existing-entries] [--dry-run]';

const WITHOUT_AMOUNT_HINT =
	"Linhas sem valor: preencha na planilha ou rode de novo com --skip-without-amount para deixá-las de fora (o paciente é cadastrado e os retornos ficam com ele).";
const EXISTING_ENTRIES_HINT =
	"Para importar em uma clínica que já tem lançamentos, rode de novo com --allow-existing-entries.";

const { values } = parseArgs({
	options: {
		...SPREADSHEET_OPTIONS,
		"allow-existing-entries": { type: "boolean", default: false },
		"dry-run": { type: "boolean", default: false },
	},
});
const { file, clinic } = values;
if (!file || !clinic) {
	console.error(USAGE);
	process.exit(1);
}

await runCommand(async () => {
	const { repos, context, workbook } = await openSpreadsheetCommand({ file, clinic });
	const result = await importSpreadsheet(repos, context, {
		workbook,
		contractProcedure: values["contract-procedure"],
		skipWithoutAmount: values["skip-without-amount"],
		allowExistingEntries: values["allow-existing-entries"],
		dryRun: values["dry-run"],
	});
	console.log(importReportLines(result).join("\n"));
	if (result.issues.some((issue) => issue.code === "without_amount")) {
		console.log(WITHOUT_AMOUNT_HINT);
	}
	if (result.issues.some((issue) => issue.code === "existing_entries")) {
		console.log(EXISTING_ENTRIES_HINT);
	}
	return result.status === "rejected" ? 1 : 0;
});
