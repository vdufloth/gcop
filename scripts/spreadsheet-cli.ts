import { readFile } from "node:fs/promises";
import type { SpreadsheetGrids } from "../src/core/domain/spreadsheet/grid.ts";
import type { Repositories } from "../src/core/ports/index.ts";
import {
	type ClinicContext,
	DomainError,
	resolveClinicContext,
} from "../src/core/use-cases/context.ts";
import { createDb } from "../src/infra/db/client.ts";
import { hasPendingMigrations } from "../src/infra/db/migrate.ts";
import { createRepositories } from "../src/infra/db/repositories/index.ts";
import { readWorkbookGrids } from "../src/infra/xlsx/workbook-grids.ts";

/* What the spreadsheet commands (`import-xlsx.ts`, `parity-xlsx.ts`) share. */

/** The command-line options both commands read (`node:util` `parseArgs`). */
export const SPREADSHEET_OPTIONS = {
	file: { type: "string" },
	clinic: { type: "string" },
	"contract-procedure": { type: "string" },
	"skip-without-amount": { type: "boolean", default: false },
} as const;

export interface SpreadsheetCommand {
	repos: Repositories;
	context: ClinicContext;
	workbook: SpreadsheetGrids;
}

/**
 * The context of the clinic's first owner: these commands are run by whoever
 * operates the server, on behalf of the clinic, like `create-user.ts`.
 */
async function ownerContext(
	repos: Repositories,
	clinicSlug: string,
): Promise<ClinicContext> {
	const clinic = await repos.clinics.findBySlug(clinicSlug);
	if (!clinic)
		throw new DomainError("not_found", `Clínica "${clinicSlug}" não encontrada.`);
	const members = await repos.clinics.listMembers(clinic.id);
	const owner = members.find((member) => member.role === "owner") ?? members[0];
	if (!owner) {
		throw new DomainError(
			"invalid",
			`A clínica "${clinicSlug}" não tem usuário. Crie um com user:create antes de importar.`,
		);
	}
	return resolveClinicContext(repos, { clinicSlug, userId: owner.userId });
}

/**
 * The workbook as grids. Whatever the library says about a file it cannot
 * read may quote the file, so only a fixed message leaves here.
 */
async function workbookAt(file: string): Promise<SpreadsheetGrids> {
	const bytes = await readFile(file);
	try {
		return await readWorkbookGrids(bytes);
	} catch {
		throw new DomainError(
			"invalid",
			"Não foi possível ler a planilha: o arquivo não é um .xlsx válido ou está em um formato inesperado.",
		);
	}
}

/**
 * Opens the database, finds the clinic and reads the workbook from where it
 * is. The file is only read: nothing of it is copied or kept.
 *
 * Example: `await openSpreadsheetCommand({ file: "/caminho/2026.xlsx", clinic: "exemplo" })`.
 */
export async function openSpreadsheetCommand(target: {
	file: string;
	clinic: string;
}): Promise<SpreadsheetCommand> {
	const workbook = await workbookAt(target.file);
	const db = createDb(process.env.DATABASE_URL ?? "./data/gcop.db");
	// A simulation or a check must not change the schema as a side effect.
	if (hasPendingMigrations(db)) {
		throw new DomainError(
			"invalid",
			"O banco não está com as migrations aplicadas. Rode `mise run db:migrate` (no servidor, elas são aplicadas ao subir) e tente de novo.",
		);
	}
	const repos = createRepositories(db);
	return { repos, context: await ownerContext(repos, target.clinic), workbook };
}

/**
 * What the operator reads about a failure. An error nobody foresaw is named by
 * its type only: its message or stack could quote a cell of the workbook.
 */
function operatorMessage(error: unknown, missingFile: boolean): string {
	if (missingFile) return "Arquivo da planilha não encontrado.";
	if (error instanceof DomainError) return error.message;
	const kind = error instanceof Error ? error.name : typeof error;
	return `Falha inesperada (${kind}): nada foi gravado. O detalhe não é mostrado porque pode conter dados da planilha.`;
}

/**
 * Runs a command and ends the process: with its exit code or, for a mistake
 * the operator can fix (no such clinic, no such file), with the message and 1.
 * Any other failure ends with 1 and a message without details.
 *
 * Example: `await runCommand(async () => (ok ? 0 : 1))`.
 */
export async function runCommand(command: () => Promise<number>): Promise<never> {
	try {
		process.exit(await command());
	} catch (error) {
		const missingFile =
			error instanceof Error && "code" in error && error.code === "ENOENT";
		console.error(operatorMessage(error, missingFile));
		process.exit(1);
	}
}
