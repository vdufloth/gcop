import { beforeEach, describe, expect, it } from "vitest";
import {
	categoryNamed,
	expenseOfMonth,
	seedRecurringExpense,
} from "../../test-support/expense-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import type { ClinicContext } from "./context.ts";
import {
	createExpenseSeries,
	endExpenseSeries,
	extendExpenseSeries,
	updateExpenseSeries,
} from "./expense-series.ts";
import { deleteExpense, payExpense } from "./expenses.ts";

let app: TestApp;
let context: ClinicContext;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
});

async function monthsOf(seriesId: string) {
	const all = await app.repos.expenses.listOfSeries(context.clinic.id, seriesId);
	return all.map((expense) => [
		expense.seriesMonth,
		expense.dueDate,
		expense.amountCents,
	]);
}

describe("createExpenseSeries", () => {
	it("generates one expense per month up to December of next year, on the due day", async () => {
		const { id } = await createExpenseSeries(app.repos, context, {
			description: "Aluguel",
			categoryId: await categoryNamed(app, context, "Aluguel e condomínio"),
			amountCents: 100_000,
			dueDay: 31,
			startMonth: "2027-01",
			firstPaidDate: "2027-01-31",
		});
		const months = await monthsOf(id);
		// TEST_NOW is March 2027: up to December 2028.
		expect(months).toHaveLength(24);
		expect(months[1]).toEqual(["2027-02", "2027-02-28", 100_000]);
		const january = await expenseOfMonth(app, context, id, "2027-01");
		expect(january.paidDate).toBe("2027-01-31");
		const series = await app.repos.expenseSeries.findById(context.clinic.id, id);
		expect(series?.generatedUntil).toBe("2028-12");
	});

	it("stops at its last month and refuses one before the first", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-03",
			endMonth: "2027-05",
		});
		expect(await monthsOf(id)).toHaveLength(3);
		await expect(
			seedRecurringExpense(app, context, {
				amountCents: 100,
				startMonth: "2027-03",
				endMonth: "2027-02",
			}),
		).rejects.toThrow(
			"O último mês (fevereiro de 2027) não pode ser anterior ao primeiro",
		);
	});
});

describe("updateExpenseSeries", () => {
	it("changes this month and the following unpaid ones only", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100_000,
			startMonth: "2027-01",
		});
		const april = await expenseOfMonth(app, context, id, "2027-04");
		await payExpense(app.repos, context, {
			id: april.id,
			version: 1,
			paidDate: "2027-03-15",
			amountCents: 100_000,
		});
		const { updated } = await updateExpenseSeries(app.repos, context, {
			id,
			version: 1,
			fromMonth: "2027-03",
			description: "Aluguel novo",
			categoryId: await categoryNamed(app, context, "Aluguel e condomínio"),
			amountCents: 150_000,
			dueDay: 5,
		});
		// March to December 2028 (22 months), April paid.
		expect(updated).toBe(21);
		const months = await monthsOf(id);
		expect(months.slice(1, 4)).toEqual([
			["2027-02", "2027-02-10", 100_000],
			["2027-03", "2027-03-05", 150_000],
			["2027-04", "2027-04-10", 100_000],
		]);
	});
});

describe("endExpenseSeries", () => {
	it("deletes the unpaid ones from the month on and keeps the paid", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
		});
		const july = await expenseOfMonth(app, context, id, "2027-07");
		await payExpense(app.repos, context, {
			id: july.id,
			version: 1,
			paidDate: "2027-03-01",
			amountCents: 100,
		});
		const { deleted } = await endExpenseSeries(app.repos, context, {
			id,
			version: 1,
			fromMonth: "2027-06",
		});
		expect(deleted).toBe(18);
		expect((await monthsOf(id)).map(([month]) => month)).toEqual([
			"2027-01",
			"2027-02",
			"2027-03",
			"2027-04",
			"2027-05",
			"2027-07",
		]);
		await expect(
			endExpenseSeries(app.repos, context, { id, version: 2, fromMonth: "2027-09" }),
		).rejects.toThrow("Esta despesa já termina em maio de 2027.");
		await expect(
			endExpenseSeries(app.repos, context, { id, version: 2, fromMonth: "2027-01" }),
		).rejects.toThrow("Esta despesa começa em janeiro de 2027");
	});
});

describe("extendExpenseSeries", () => {
	it("generates the months after the last one, once, without bringing back a deleted month", async () => {
		const open = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
		});
		const ended = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
			endMonth: "2029-03",
		});
		const may = await expenseOfMonth(app, context, open, "2027-05");
		await deleteExpense(app.repos, context, { id: may.id });

		expect(await extendExpenseSeries(app.repos, context, { until: "2029-12" })).toEqual(
			{
				created: 12 + 3,
			},
		);
		expect(await extendExpenseSeries(app.repos, context, { until: "2029-12" })).toEqual(
			{
				created: 0,
			},
		);
		expect(await monthsOf(open)).toHaveLength(36 - 1);
		expect(await monthsOf(ended)).toHaveLength(27);
		await expect(
			extendExpenseSeries(app.repos, context, { until: "2032-04" }),
		).rejects.toThrow("Gere no máximo até fevereiro de 2032.");
	});
});
