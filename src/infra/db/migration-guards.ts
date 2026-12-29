import { sql } from "drizzle-orm";
import { DomainError } from "../../core/use-cases/context.ts";
import type { Db } from "./client.ts";

/*
 * What must hold before the migrations that take something away. Each guard
 * only reads, and runs before any migration is applied: when it throws, the
 * database is as it was and the previous version still opens it. The messages
 * have counts only, never a record.
 */

/** The first migration without contracts in `entries` (`0008_other_revenue`). */
const CONTRACTS_LEAVE_ENTRIES = 9;

function hasTable(db: Db, name: string): boolean {
	const found = db.get<{ total: number }>(
		sql`select count(*) as total from sqlite_master where type = 'table' and name = ${name}`,
	);
	return Number(found?.total ?? 0) > 0;
}

/**
 * Migration 0008 turns contracts into other revenue, which has no material, no
 * follow-up, no clinical note and always an amount. Nothing is thrown away
 * silently: a contract that would lose something stops the migration.
 */
export function assertContractsCanLeave(db: Db, applied: number): void {
	if (applied === 0 || applied >= CONTRACTS_LEAVE_ENTRIES) return;
	const contractsWith = (condition: string): number => {
		const row = db.get<{ total: number }>(
			sql.raw(
				`select count(*) as total from entries e where e.kind = 'contract' and ${condition}`,
			),
		);
		return Number(row?.total ?? 0);
	};
	const linkedIn = (table: string) =>
		`exists (select 1 from ${table} t where t.entry_id = e.id and t.clinic_id = e.clinic_id)`;
	const hasNotes = hasTable(db, "clinical_notes");
	const material = contractsWith("e.material_cents > 0");
	const followUps = contractsWith(linkedIn("follow_ups"));
	const notes = hasNotes ? contractsWith(linkedIn("clinical_notes")) : 0;
	const empty = contractsWith(`e.amount_cents = 0 and not ${linkedIn("receipts")}`);
	if (material + followUps + notes + empty === 0) return;
	throw new DomainError(
		"invalid",
		`Migração interrompida, nada foi gravado. Contratos com material: ${material}; com retorno: ${followUps}; com anotação clínica: ${notes}; sem valor: ${empty}.`,
	);
}

/**
 * The fixed costs with an amount that nothing shows to have become expenses.
 * The version before migration 0014 converted all the costs of a clinic in one
 * transaction, so one expense (or recurring expense) described like one of its
 * costs proves the clinic, whatever was edited or deleted since. A cost, or a
 * month of it, written after the oldest of those was not in that conversion.
 */
const UNCONVERTED_COSTS = `
	with converted as (
		select t.clinic_id, min(t.created_at) as at
		from (
			select clinic_id, description, created_at from expenses
			union all
			select clinic_id, description, created_at from expense_series
		) t
		where exists (
			select 1 from fixed_costs c
			where c.clinic_id = t.clinic_id and c.description = t.description
		)
		group by t.clinic_id
	)
	select count(distinct f.clinic_id) as clinics, count(*) as costs
	from fixed_costs f
	left join converted on converted.clinic_id = f.clinic_id
	where (
		f.default_cents > 0
		or exists (
			select 1 from fixed_cost_overrides o
			where o.clinic_id = f.clinic_id and o.fixed_cost_id = f.id and o.amount_cents > 0
		)
	) and (
		converted.at is null
		or f.updated_at > converted.at
		or exists (
			select 1 from fixed_cost_overrides o
			where o.clinic_id = f.clinic_id and o.fixed_cost_id = f.id
				and o.updated_at > converted.at
		)
	)`;

/** Before the table of expenses (migration 0003) nothing was converted. */
const ALL_COSTS =
	"select count(distinct clinic_id) as clinics, count(*) as costs from fixed_costs";

/**
 * Migration 0014 deletes the old fixed costs (phase 11). A clinic whose costs
 * are not proven to be expenses stops it, also when in doubt: a clinic that
 * deleted every expense looks the same as one never converted. The README
 * ("Custos fixos não convertidos") says how to go on.
 */
export function assertFixedCostsConverted(db: Db): void {
	if (!hasTable(db, "fixed_costs")) return;
	const query = hasTable(db, "expenses") ? UNCONVERTED_COSTS : ALL_COSTS;
	const found = db.get<{ clinics: number; costs: number }>(sql.raw(query));
	const clinics = Number(found?.clinics ?? 0);
	if (clinics === 0) return;
	throw new DomainError(
		"invalid",
		`Migração interrompida, nada foi gravado. Clínicas com custos fixos sem prova de que viraram despesas: ${clinics}; custos fixos: ${Number(found?.costs ?? 0)}. Veja "Custos fixos não convertidos" no README.`,
	);
}
