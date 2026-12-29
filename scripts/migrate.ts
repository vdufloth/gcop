/** Applies pending migrations, then the data steps. Usage: node scripts/migrate.ts */
import { type IsoDate, todayIn } from "../src/core/domain/dates.ts";
import { counted } from "../src/core/domain/text.ts";
import type { Clinic } from "../src/core/ports/index.ts";
import { DomainError } from "../src/core/use-cases/context.ts";
import { migrateClinicToExpenses } from "../src/core/use-cases/expense-migration.ts";
import { markPastTransfersPaid } from "../src/core/use-cases/past-transfers.ts";
import { createDb } from "../src/infra/db/client.ts";
import { runMigrations } from "../src/infra/db/migrate.ts";
import { createRepositories } from "../src/infra/db/repositories/index.ts";

const url = process.env.DATABASE_URL ?? "./data/gcop.db";
const db = createDb(url);
runMigrations(db);
console.log(`Migrations applied to ${url}`);
const repos = createRepositories(db);

/**
 * Runs a data step of one clinic (each in a transaction of its own). A failure
 * stops the start on purpose (the deploy then goes back to the previous
 * version): the log names the clinic and the kind of error, never a record of it.
 */
async function stepOf<Done>(
	clinic: Clinic,
	name: string,
	step: () => Promise<Done>,
): Promise<Done> {
	try {
		return await step();
	} catch (error) {
		const kind = error instanceof DomainError ? error.code : (error as Error).name;
		console.error(
			`${clinic.slug}: ${name} falhou (${kind}); nada dessa etapa foi gravado nessa clínica.`,
		);
		throw error;
	}
}

/** Phase 11: chart of accounts and fixed costs as expenses, once per clinic. */
async function convertExpenses(clinic: Clinic, today: IsoDate): Promise<void> {
	const done = await stepOf(clinic, "conversão dos custos fixos", () =>
		migrateClinicToExpenses(repos, clinic, today),
	);
	if (done.chartSeeded) console.log(`${clinic.slug}: plano de contas padrão criado`);
	if (done.converted) {
		const { series, expenses } = done.converted;
		console.log(
			`${clinic.slug}: custos fixos convertidos em ${counted(expenses, "despesa", "despesas")} e ${counted(series, "despesa recorrente", "despesas recorrentes")}`,
		);
	}
}

/** Phase 15.9: the transfers already due are marked as paid, once per clinic. */
async function settlePastTransfers(clinic: Clinic, today: IsoDate): Promise<void> {
	const done = await stepOf(clinic, "marcação dos repasses passados", () =>
		markPastTransfersPaid(repos, clinic, today),
	);
	if (done === null) return;
	console.log(
		`${clinic.slug}: ${counted(done.marked, "repasse passado marcado como pago", "repasses passados marcados como pagos")} no vencimento`,
	);
}

for (const clinic of await repos.clinics.listAll()) {
	const today = todayIn(clinic.timeZone);
	await convertExpenses(clinic, today);
	await settlePastTransfers(clinic, today);
}
