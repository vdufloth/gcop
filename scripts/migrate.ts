/** Applies pending migrations, then the data steps. Usage: node scripts/migrate.ts */
import { todayIn } from "../src/core/domain/dates.ts";
import { counted } from "../src/core/domain/text.ts";
import type { Clinic } from "../src/core/ports/index.ts";
import { DomainError } from "../src/core/use-cases/context.ts";
import { migrateClinicToExpenses } from "../src/core/use-cases/expense-migration.ts";
import { createDb } from "../src/infra/db/client.ts";
import { runMigrations } from "../src/infra/db/migrate.ts";
import { createRepositories } from "../src/infra/db/repositories/index.ts";

const url = process.env.DATABASE_URL ?? "./data/gcop.db";
const db = createDb(url);
runMigrations(db);
console.log(`Migrations applied to ${url}`);
const repos = createRepositories(db);

/**
 * Phase 11: chart of accounts and fixed costs as expenses (each clinic once,
 * in a transaction of its own). A failure stops the start on purpose (the
 * deploy then goes back to the previous version): the log names the clinic
 * and the kind of error, never a record of it.
 */
async function migrateClinic(clinic: Clinic) {
	try {
		return await migrateClinicToExpenses(repos, clinic, todayIn(clinic.timeZone));
	} catch (error) {
		const kind = error instanceof DomainError ? error.code : (error as Error).name;
		console.error(
			`${clinic.slug}: conversão dos custos fixos falhou (${kind}); nada foi gravado nessa clínica.`,
		);
		throw error;
	}
}

for (const clinic of await repos.clinics.listAll()) {
	const done = await migrateClinic(clinic);
	if (done.chartSeeded) console.log(`${clinic.slug}: plano de contas padrão criado`);
	if (done.converted) {
		const { series, expenses } = done.converted;
		console.log(
			`${clinic.slug}: custos fixos convertidos em ${counted(expenses, "despesa", "despesas")} e ${counted(series, "despesa recorrente", "despesas recorrentes")}`,
		);
	}
}
