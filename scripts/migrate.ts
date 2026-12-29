/** Applies pending migrations, then the data steps. Usage: node scripts/migrate.ts */
import { type IsoDate, todayIn } from "../src/core/domain/dates.ts";
import { counted } from "../src/core/domain/text.ts";
import type { Clinic } from "../src/core/ports/index.ts";
import { DomainError } from "../src/core/use-cases/context.ts";
import { seedDefaultChart } from "../src/core/use-cases/expense-categories.ts";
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

/** Every clinic has a chart of accounts: the default one, when it has none. */
async function ensureChart(clinic: Clinic): Promise<void> {
	const seeded = await stepOf(clinic, "criação do plano de contas", () =>
		repos.transaction((tx) => seedDefaultChart(tx, clinic.id)),
	);
	if (seeded) console.log(`${clinic.slug}: plano de contas padrão criado`);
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
	await ensureChart(clinic);
	await settlePastTransfers(clinic, todayIn(clinic.timeZone));
}
