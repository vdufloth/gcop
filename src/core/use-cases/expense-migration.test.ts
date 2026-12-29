import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { addMonths, type YearMonth } from "../domain/dates.ts";
import { totalFixedCosts } from "../domain/fixed-cost.ts";
import { newId } from "../domain/id.ts";
import type { ClinicContext } from "./context.ts";
import {
	migrateClinicToExpenses,
	verifyExpenseMigration,
} from "./expense-migration.ts";
import { createFixedCost, setFixedCostMonth } from "./fixed-costs.ts";
import { getYearlyStatement } from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
});

async function seedFixedCosts(): Promise<void> {
	const rent = await createFixedCost(app.repos, context, {
		description: "Aluguel Exemplo",
		category: "Estrutura",
		defaultCents: 100_000,
		activeFrom: "2026-01",
	});
	await setFixedCostMonth(app.repos, context, {
		id: rent.id,
		month: "2026-03",
		amountCents: 120_000,
	});
	await createFixedCost(app.repos, context, {
		description: "Curso",
		defaultCents: 3000,
		activeFrom: "2026-02",
		activeUntil: "2026-05",
	});
}

/** The old fixed costs of each month, as the Resumo counted them before. */
async function oldTotals(): Promise<Map<YearMonth, number>> {
	const costs = await app.repos.fixedCosts.list(context.clinic.id);
	const totals = new Map<YearMonth, number>();
	for (
		let month: YearMonth = "2026-01";
		month <= "2028-12";
		month = addMonths(month, 1)
	) {
		totals.set(month, totalFixedCosts(costs, month));
	}
	return totals;
}

describe("migrateClinicToExpenses", () => {
	it("leaves every month of the Resumo as it was, 2026 to the horizon", async () => {
		await seedFixedCosts();
		const before = await oldTotals();

		const done = await migrateClinicToExpenses(app.repos, context.clinic, "2027-03-15");

		expect(done.converted).toEqual({ series: 1, expenses: 36 + 4 });
		for (const year of [2026, 2027, 2028]) {
			const { months } = await getYearlyStatement(app.repos, context, { year });
			for (const month of months) {
				expect(month.expensesCents, month.month).toBe(before.get(month.month));
			}
		}
	});

	it("puts an unknown category in the migrated group and pays the past months", async () => {
		await seedFixedCosts();
		await migrateClinicToExpenses(app.repos, context.clinic, "2027-03-15");
		const categories = await app.repos.chartOfAccounts.listCategories(
			context.clinic.id,
		);
		const groups = await app.repos.chartOfAccounts.listGroups(context.clinic.id);
		const estrutura = categories.find((category) => category.name === "Estrutura");
		expect(groups.find((group) => group.id === estrutura?.groupId)).toMatchObject({
			name: "Custos fixos (migrados)",
			kind: "result",
		});
		const feb = await app.repos.expenses.listByDueDate(context.clinic.id, {
			from: "2027-02-01",
			to: "2027-03-31",
		});
		expect(feb.map((expense) => expense.paidDate)).toEqual(["2027-02-28", null]);
	});

	it("verifies month by month, and sees a change made afterwards", async () => {
		await seedFixedCosts();
		await migrateClinicToExpenses(app.repos, context.clinic, "2027-03-15");
		const checks = await verifyExpenseMigration(
			app.repos,
			context.clinic,
			"2027-03-15",
		);
		expect(checks[0]?.month).toBe("2026-01");
		expect(checks.at(-1)?.month).toBe("2028-12");
		expect(checks.every((check) => check.equal)).toBe(true);

		const [march] = await app.repos.expenses.listByDueDate(context.clinic.id, {
			from: "2026-03-01",
			to: "2026-03-31",
		});
		if (!march) throw new Error("no expense");
		await app.repos.expenses.delete(context.clinic.id, march.id);
		const after = await verifyExpenseMigration(app.repos, context.clinic, "2027-03-15");
		expect(after.filter((check) => !check.equal).map((check) => check.month)).toEqual([
			"2026-03",
		]);
	});

	it("keeps a cost named like a cash-only category in the result", async () => {
		await createFixedCost(app.repos, context, {
			description: "Parcela da cadeira",
			category: "Equipamentos",
			defaultCents: 50_000,
			activeFrom: "2026-01",
		});
		await migrateClinicToExpenses(app.repos, context.clinic, "2027-03-15");
		const checks = await verifyExpenseMigration(
			app.repos,
			context.clinic,
			"2027-03-15",
		);
		expect(checks.every((check) => check.equal)).toBe(true);
		const names = (
			await app.repos.chartOfAccounts.listCategories(context.clinic.id)
		).map((category) => category.name);
		expect(names).toContain("Equipamentos (custo fixo)");
	});

	it("keeps last year when it runs in January, also for a cost without a first month", async () => {
		await seedFixedCosts();
		const open = await createFixedCost(app.repos, context, {
			description: "Desde sempre",
			defaultCents: 700,
			activeFrom: "2026-01",
		});
		// A cost saved before the first month was required.
		await app.repos.fixedCosts.update(
			context.clinic.id,
			open.id,
			{ activeFrom: null },
			1,
		);
		const before = await oldTotals();

		await migrateClinicToExpenses(app.repos, context.clinic, "2027-01-10");

		const { months: year } = await getYearlyStatement(app.repos, context, {
			year: 2026,
		});
		for (const month of year) {
			expect(month.expensesCents, month.month).toBe(before.get(month.month));
		}
		const checks = await verifyExpenseMigration(
			app.repos,
			context.clinic,
			"2027-01-10",
		);
		expect(checks[0]?.month).toBe("2026-01");
	});

	it("runs once: again it writes nothing", async () => {
		await seedFixedCosts();
		await migrateClinicToExpenses(app.repos, context.clinic, "2027-03-15");
		const again = await migrateClinicToExpenses(
			app.repos,
			context.clinic,
			"2027-03-15",
		);
		expect(again).toEqual({ chartSeeded: false, converted: null });
	});

	it("gives a clinic without a chart the default one", async () => {
		const id = newId();
		await app.repos.clinics.insert({
			...context.clinic,
			id,
			slug: "sem-plano",
		});
		const done = await migrateClinicToExpenses(app.repos, { id }, "2027-03-15");
		expect(done).toEqual({ chartSeeded: true, converted: null });
		expect((await app.repos.chartOfAccounts.listGroups(id)).length).toBeGreaterThan(0);
	});
});
