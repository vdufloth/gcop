import type { Db } from "../infra/db/client.ts";

/*
 * Rows of invented data written straight into the tables of an old schema
 * (`databaseAt`), for the migration tests.
 */

const NOW = 1;

/** Inserts a row of invented data straight into a table of the old schema. */
export function insert(db: Db, table: string, row: Record<string, unknown>): void {
	const columns = Object.keys(row);
	db.$client
		.prepare(
			`insert into ${table} (${columns.join(", ")}) values (${columns.map(() => "?").join(", ")})`,
		)
		.run(...Object.values(row));
}

export const stamps = { created_at: NOW, updated_at: NOW };

export function seedRegistry(db: Db): void {
	insert(db, "clinics", {
		id: "c1",
		slug: "exemplo",
		name: "Clínica Exemplo",
		time_zone: "America/Sao_Paulo",
		tax_rate_bps: 600,
		follow_up_alert_days: 7,
		theme: "lavanda",
		...stamps,
	});
	insert(db, "patients", {
		id: "pat",
		clinic_id: "c1",
		name: "Paciente Teste",
		search_name: "paciente teste",
		active: 1,
		version: 1,
		...stamps,
	});
	insert(db, "payers", {
		id: "pay",
		clinic_id: "c1",
		name: "Prefeitura Exemplo",
		name_key: "prefeitura exemplo",
		active: 1,
		...stamps,
	});
	insert(db, "partners", {
		id: "par",
		clinic_id: "c1",
		name: "Parceira A",
		name_key: "parceira a",
		commission_rate_bps: 4000,
		active: 1,
		...stamps,
	});
}

export function entry(db: Db, id: string, row: Record<string, unknown> = {}): void {
	insert(db, "entries", {
		id,
		clinic_id: "c1",
		kind: "contract",
		date: "2027-02-03",
		payer_id: "pay",
		amount_cents: 200_000,
		has_invoice: 1,
		tax_rate_bps: 600,
		commission_rate_bps: 0,
		material_cents: 0,
		version: 3,
		...stamps,
		...row,
	});
}

export function receipt(
	db: Db,
	id: string,
	entryId: string,
	row: Record<string, unknown>,
) {
	insert(db, "receipts", {
		id,
		clinic_id: "c1",
		entry_id: entryId,
		date: "2027-02-28",
		amount_cents: 100_000,
		has_invoice: 1,
		tax_rate_bps: 600,
		commission_rate_bps: 0,
		version: 1,
		...stamps,
		...row,
	});
}

export function rows(db: Db, id: string): Record<string, unknown> | undefined {
	return db.$client.prepare("select * from receipts where id = ?").get(id) as
		| Record<string, unknown>
		| undefined;
}

export const count = (db: Db, table: string) =>
	(db.$client.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;

type Row = Record<string, unknown>;

/** Every table but the list of migrations, with its rows. */
export function everything(db: Db): Record<string, Row[]> {
	const tables = db.$client
		.prepare(
			"select name from sqlite_master where type = 'table' and name not like '\\_\\_%' escape '\\' order by name",
		)
		.all() as { name: string }[];
	return Object.fromEntries(
		tables.map(({ name }) => [
			name,
			db.$client.prepare(`select * from "${name}" order by rowid`).all() as Row[],
		]),
	);
}

/**
 * What the last migrations do to any older database, for the tests of the
 * migrations before them: 0013 adds two columns to every clinic and a table,
 * 0014 deletes the old fixed costs.
 */
export function withLaterMigrations(
	tables: Record<string, Row[]>,
): Record<string, Row[]> {
	const { fixed_costs: _, fixed_cost_overrides: __, ...kept } = tables;
	return {
		...kept,
		clinics: (tables.clinics ?? []).map((row) => ({
			...row,
			transfer_due_day: 10,
			past_transfers_marked: 0,
		})),
		transfer_payments: [],
	};
}
