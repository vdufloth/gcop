/**
 * Phase 11: checks, after the deploy, that the old fixed costs became
 * expenses without changing any month of the Resumo (docs/ai/roadmap.md, 11c).
 * Writes nothing.
 *
 *   node scripts/verify-expenses.ts --clinic <slug>
 *
 * Prints each month as "igual" or "diferente", never an amount, and exits
 * with 1 when a month differs.
 */
import { parseArgs } from "node:util";
import { todayIn } from "../src/core/domain/dates.ts";
import { DomainError } from "../src/core/use-cases/context.ts";
import { verifyExpenseMigration } from "../src/core/use-cases/expense-migration.ts";
import { createDb } from "../src/infra/db/client.ts";
import { hasPendingMigrations } from "../src/infra/db/migrate.ts";
import { createRepositories } from "../src/infra/db/repositories/index.ts";
import { runCommand } from "./spreadsheet-cli.ts";

const { values } = parseArgs({ options: { clinic: { type: "string" } } });
const slug = values.clinic;
if (!slug) {
	console.error("Usage: node scripts/verify-expenses.ts --clinic <slug>");
	process.exit(1);
}

await runCommand(async () => {
	const db = createDb(process.env.DATABASE_URL ?? "./data/gcop.db");
	if (hasPendingMigrations(db)) {
		throw new DomainError(
			"invalid",
			"O banco não está com as migrations aplicadas. Rode `mise run db:migrate` e tente de novo.",
		);
	}
	const repos = createRepositories(db);
	const clinic = await repos.clinics.findBySlug(slug);
	if (!clinic) throw new DomainError("not_found", `Clínica "${slug}" não encontrada.`);
	const checks = await verifyExpenseMigration(repos, clinic, todayIn(clinic.timeZone));
	for (const check of checks) {
		console.log(`${check.month}: ${check.equal ? "igual" : "diferente"}`);
	}
	const different = checks.filter((check) => !check.equal).length;
	console.log(
		different === 0
			? "Todos os meses iguais: os custos fixos viraram despesas sem mudar o Resumo."
			: `${different} ${different === 1 ? "mês diferente" : "meses diferentes"}.`,
	);
	return different === 0 ? 0 : 1;
});
