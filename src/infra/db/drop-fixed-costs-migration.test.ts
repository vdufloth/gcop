import { beforeEach, describe, expect, it } from "vitest";
import {
	everything,
	insert,
	seedRegistry,
	stamps,
	withLaterMigrations,
} from "../../test-support/old-rows.ts";
import { databaseAt } from "../../test-support/old-schema.ts";
import { createDb, type Db } from "./client.ts";
import { runMigrations } from "./migrate.ts";

/*
 * Migration 0014 deletes the old fixed costs, and the guard before it: only
 * the ones already converted into expenses may go. From the database that is
 * published (0010).
 */

/** The conversion ran at this moment; the costs are older (`stamps`). */
const CONVERTED_AT = 1000;

let db: Db;

beforeEach(() => {
	db = databaseAt("0010_appointments");
	seedRegistry(db);
	clinic("c2", "outra");
	clinic("c3", "sem-custos");
});

function clinic(id: string, slug: string): void {
	insert(db, "clinics", {
		id,
		slug,
		name: `Clínica ${slug}`,
		time_zone: "America/Sao_Paulo",
		tax_rate_bps: 600,
		follow_up_alert_days: 7,
		theme: "menta",
		...stamps,
	});
}

function cost(clinicId: string, id: string, row: Record<string, unknown> = {}): void {
	insert(db, "fixed_costs", {
		id,
		clinic_id: clinicId,
		description: "Aluguel Exemplo",
		default_cents: 100_000,
		active_from: "2026-01",
		version: 1,
		...stamps,
		...row,
	});
}

function monthAmount(clinicId: string, costId: string, row = {}): void {
	insert(db, "fixed_cost_overrides", {
		id: `${costId}-month`,
		clinic_id: clinicId,
		fixed_cost_id: costId,
		month: "2026-03",
		amount_cents: 120_000,
		...stamps,
		...row,
	});
}

const written = { version: 1, created_at: CONVERTED_AT, updated_at: CONVERTED_AT };

/** The category, one recurring expense and one of its months, as the conversion left them. */
function convertedExpenses(clinicId: string, description = "Aluguel Exemplo"): void {
	const own = { ...stamps, clinic_id: clinicId, active: 1 };
	const group = { name: "Ocupação", name_key: "ocupacao", kind: "result" };
	insert(db, "expense_groups", {
		...own,
		...group,
		id: `${clinicId}-g`,
		sort_order: 1,
	});
	insert(db, "expense_categories", {
		...own,
		id: `${clinicId}-cat`,
		group_id: `${clinicId}-g`,
		name: "Estrutura",
		name_key: "estrutura",
	});
	const shared = {
		...written,
		clinic_id: clinicId,
		description,
		category_id: `${clinicId}-cat`,
		amount_cents: 100_000,
	};
	insert(db, "expense_series", {
		...shared,
		id: `${clinicId}-s`,
		due_day: 31,
		start_month: "2026-01",
		generated_until: "2027-12",
	});
	insert(db, "expenses", {
		...shared,
		id: `${clinicId}-e`,
		due_date: "2026-01-31",
		paid_date: "2026-01-31",
		series_id: `${clinicId}-s`,
		series_month: "2026-01",
	});
}

/** The migration stops with these counts, and nothing at all is written. */
function expectStopped(clinics: number, costs: number): void {
	const before = everything(db);
	const schema = db.$client.prepare("select * from sqlite_master").all();
	const applied = db.$client.prepare("select * from __drizzle_migrations").all();
	expect(() => runMigrations(db)).toThrow(
		new RegExp(`nada foi gravado.* despesas: ${clinics}; custos fixos: ${costs}\\.`),
	);
	expect(everything(db)).toEqual(before);
	expect(db.$client.prepare("select * from sqlite_master").all()).toEqual(schema);
	expect(db.$client.prepare("select * from __drizzle_migrations").all()).toEqual(
		applied,
	);
}

/** The migration goes through, and only the old fixed costs are gone. */
function expectDropped(): void {
	const before = everything(db);
	runMigrations(db);
	expect(everything(db)).toEqual(withLaterMigrations(before));
	expect(everything(db)).not.toHaveProperty("fixed_costs");
	expect(everything(db)).not.toHaveProperty("fixed_cost_overrides");
}

describe("a converted database", () => {
	it("loses the old fixed costs and nothing else, with several clinics and one without costs", () => {
		for (const clinicId of ["c1", "c2"]) {
			cost(clinicId, `${clinicId}-rent`);
			monthAmount(clinicId, `${clinicId}-rent`);
			convertedExpenses(clinicId);
		}
		expectDropped();
	});

	it("is still converted after its expenses were renamed or deleted, while one tells", () => {
		cost("c1", "rent");
		cost("c1", "course", { description: "Curso" });
		convertedExpenses("c1");
		db.$client.exec("update expenses set description = 'Sala', updated_at = 5000");
		expectDropped();
	});

	it("starts again as it is", () => {
		runMigrations(db);
		const before = everything(db);
		runMigrations(db);
		expect(everything(db)).toEqual(before);
	});
});

describe("a database that passes without a conversion", () => {
	it("is a new one", () => {
		const fresh = createDb(":memory:");
		runMigrations(fresh);
		expect(everything(fresh)).not.toHaveProperty("fixed_costs");
	});

	it("is one without fixed costs", expectDropped);

	it("is one whose costs never had an amount: there is nothing to convert", () => {
		cost("c1", "empty", { default_cents: null });
		cost("c1", "zero", { default_cents: 0 });
		monthAmount("c1", "zero", { amount_cents: 0 });
		expectDropped();
	});
});

describe("the guard stops before writing anything", () => {
	it("when no clinic was converted, with counts and no name", () => {
		cost("c1", "rent");
		cost("c1", "varies", { description: "Conta variável", default_cents: null });
		monthAmount("c1", "varies");
		cost("c2", "other");
		expectStopped(2, 3);
		expect(() => runMigrations(db)).not.toThrow(/Aluguel|Conta|exemplo|100/);
	});

	it("when only one of the clinics was not converted", () => {
		cost("c1", "rent");
		convertedExpenses("c1");
		cost("c2", "other");
		expectStopped(1, 1);
	});

	it("when the clinic converted and then deleted every expense", () => {
		cost("c1", "rent");
		convertedExpenses("c1");
		db.$client.exec("delete from expenses; delete from expense_series");
		expectStopped(1, 1);
	});

	it("when no expense resembles a fixed cost of the clinic", () => {
		cost("c1", "rent");
		convertedExpenses("c1", "Outra coisa");
		// The same description in another clinic proves nothing about this one.
		convertedExpenses("c2");
		expectStopped(1, 1);
	});

	it("when a cost was added or changed after the conversion", () => {
		cost("c1", "rent");
		cost("c1", "late", { description: "Curso", updated_at: CONVERTED_AT + 1 });
		convertedExpenses("c1");
		expectStopped(1, 1);
	});

	it("when the amount of a month was typed after the conversion", () => {
		cost("c1", "rent");
		monthAmount("c1", "rent", { updated_at: CONVERTED_AT + 1 });
		convertedExpenses("c1");
		expectStopped(1, 1);
	});

	it("when the database is older than the expenses", () => {
		db.$client.exec("drop table expenses; drop table expense_series");
		cost("c1", "rent");
		expectStopped(1, 1);
	});
});

it("goes back whole when one of the pending migrations fails, and completes the next time", () => {
	cost("c1", "rent");
	convertedExpenses("c1");
	const before = everything(db);
	// 0013 finds its table taken, after 0011 and 0012 ran.
	db.$client.exec("create table transfer_payments (id text)");
	expect(() => runMigrations(db)).toThrow();
	db.$client.exec("drop table transfer_payments");
	expect(everything(db)).toEqual(before);
	runMigrations(db);
	expect(everything(db)).toEqual(withLaterMigrations(before));
});
