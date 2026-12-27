/**
 * Phase 13: checks, BEFORE the deploy, that turning contracts into other
 * revenue and creating the invoices changes no month of the Resumo (received,
 * tax, commissions, material, transfers, profit) nor what is still owed.
 *
 *   node scripts/verify-revenue-migration.ts --database <path>
 *
 * The database is only read (SQLite may leave its empty -shm and -wal files
 * beside it): it is copied to a temporary folder, the copy is
 * migrated and compared, and the folder is deleted. Prints each month as
 * "igual" or "diferente", never an amount or a name, and exits with 1 when
 * something differs.
 */
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import Database from "better-sqlite3";
import { todayIn } from "../src/core/domain/dates.ts";
import { DomainError } from "../src/core/use-cases/context.ts";
import { createDb } from "../src/infra/db/client.ts";
import { runMigrations } from "../src/infra/db/migrate.ts";
import { createRepositories } from "../src/infra/db/repositories/index.ts";
import {
	compareRevenue,
	type RevenueCheck,
	readOldRevenue,
} from "../src/infra/db/revenue-check.ts";
import { runCommand } from "./run-command.ts";

const { values } = parseArgs({ options: { database: { type: "string" } } });
const source = values.database;
const MIGRATIONS = fileURLToPath(new URL("../drizzle", import.meta.url));
if (!source) {
	console.error("Usage: node scripts/verify-revenue-migration.ts --database <path>");
	process.exit(1);
}

/** A consistent copy, also of a database in use (WAL). */
async function copyTo(folder: string, path: string): Promise<string> {
	if (!existsSync(path)) {
		throw new DomainError("not_found", "Banco não encontrado nesse caminho.");
	}
	const copy = join(folder, "copy.db");
	const original = new Database(path, { readonly: true, fileMustExist: true });
	try {
		await original.backup(copy);
	} finally {
		original.close();
	}
	return copy;
}

async function check(path: string): Promise<RevenueCheck[]> {
	const db = createDb(path);
	try {
		const columns = db.$client.pragma("table_info(entries)") as { name: string }[];
		if (!columns.some((column) => column.name === "kind")) {
			throw new DomainError(
				"invalid",
				"Este banco já passou pela conversão dos contratos: não há o que comparar.",
			);
		}
		const before = readOldRevenue(db);
		runMigrations(db, MIGRATIONS);
		const repos = createRepositories(db);
		const slugs = db.$client.prepare("select slug from clinics").all() as {
			slug: string;
		}[];
		const checks: RevenueCheck[] = [];
		for (const { slug } of slugs) {
			const clinic = await repos.clinics.findBySlug(slug);
			if (!clinic) continue;
			const context = {
				clinic,
				today: todayIn(clinic.timeZone),
				userId: "",
				role: "admin" as const,
			};
			checks.push(...(await compareRevenue(db, context, before)));
		}
		return checks;
	} finally {
		db.$client.close();
	}
}

await runCommand(async () => {
	const folder = mkdtempSync(join(tmpdir(), "gcop-verify-"));
	// The copy has patient data: an interrupted run must not leave it behind.
	for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
		process.once(signal, () => {
			rmSync(folder, { recursive: true, force: true });
			process.exit(1);
		});
	}
	try {
		const checks = await check(await copyTo(folder, source));
		for (const { slug, what, different } of checks) {
			const result = different.length ? `diferente (${different.join(", ")})` : "igual";
			console.log(`${slug} ${what}: ${result}`);
		}
		const wrong = checks.filter((each) => each.different.length > 0).length;
		console.log(wrong === 0 ? "Tudo igual." : `Diferenças encontradas: ${wrong}.`);
		return wrong === 0 ? 0 : 1;
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
});
