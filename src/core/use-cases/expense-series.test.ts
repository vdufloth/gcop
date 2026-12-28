import { beforeEach, describe, expect, it } from "vitest";
import {
	categoryNamed,
	expenseOfMonth,
	seedRecurringExpense,
} from "../../test-support/expense-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { seriesEnding } from "../domain/expense-series.ts";
import type { ClinicContext } from "./context.ts";
import {
	createExpenseSeries,
	endExpenseSeries,
	extendExpenseSeries,
	listOpenExpensesOfSeries,
	missingRecurring,
	updateExpenseSeries,
} from "./expense-series.ts";
import { deleteExpense, payExpense, updateExpense } from "./expenses.ts";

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

describe("a recurring expense of zero", () => {
	const change = (id: string, amountCents: number, version = 1) => ({
		id,
		version,
		fromMonth: "2027-04",
		description: "Aluguel Exemplo",
		amountCents,
		dueDay: 10,
	});

	it("is refused when new, and as a change of one that is not of zero", async () => {
		const series = { amountCents: 0, startMonth: "2027-03" };
		await expect(seedRecurringExpense(app, context, series)).rejects.toThrow(
			"O valor da despesa deve ser maior que zero.",
		);
		const id = await seedRecurringExpense(app, context, {
			...series,
			amountCents: 100,
		});
		const categoryId = await categoryNamed(app, context, "Aluguel e condomínio");
		await expect(
			updateExpenseSeries(app.repos, context, { ...change(id, 0), categoryId }),
		).rejects.toThrow("Para zerar um mês, altere só ele.");
		expect((await expenseOfMonth(app, context, id, "2027-05")).amountCents).toBe(100);
		// One month alone may be free.
		const may = await expenseOfMonth(app, context, id, "2027-05");
		await updateExpense(app.repos, context, { ...may, amountCents: 0 });
		expect((await expenseOfMonth(app, context, id, "2027-05")).amountCents).toBe(0);
	});

	it("goes on being edited and generated when recorded before", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-03",
		});
		await app.repos.expenseSeries.update(context.clinic.id, id, { amountCents: 0 }, 1);
		const categoryId = await categoryNamed(app, context, "Aluguel e condomínio");
		await updateExpenseSeries(app.repos, context, { ...change(id, 0, 2), categoryId });
		await extendExpenseSeries(app.repos, context, { until: "2029-12" });
		expect((await expenseOfMonth(app, context, id, "2029-12")).amountCents).toBe(0);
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

	/** What the person is told before confirming. */
	async function endingOf(id: string, fromMonth: string) {
		const open = await listOpenExpensesOfSeries(app.repos, context, { id });
		return seriesEnding(open, fromMonth);
	}

	it("tells before what it deletes: how many, overdue and different", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
			endMonth: "2027-06",
		});
		const [january, february, may] = await Promise.all(
			["2027-01", "2027-02", "2027-05"].map((month) =>
				expenseOfMonth(app, context, id, month),
			),
		);
		if (!january || !february || !may) throw new Error("Expected three expenses.");
		await payExpense(app.repos, context, {
			id: january.id,
			version: 1,
			paidDate: "2027-01-10",
			amountCents: 100,
		});
		await updateExpense(app.repos, context, { ...may, amountCents: 150 });
		// Saved without a change: nothing of it is lost.
		await updateExpense(app.repos, context, { ...february });

		// Today is 15/03/2027 and each is due on the 10th: February and March are late.
		const { ids, ...counts } = await endingOf(id, "2027-02");
		expect(counts).toEqual({ count: 5, overdue: 2, different: 1 });
		expect(ids).not.toContain(january.id);
		expect(await endingOf(id, "2027-06")).toMatchObject({
			count: 1,
			overdue: 0,
			different: 0,
		});
		const input = { id, version: 1, fromMonth: "2027-02", seen: counts };
		expect(await endExpenseSeries(app.repos, context, input)).toEqual({ deleted: 5 });
	});

	it("deletes nothing when it is no longer what the person saw", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
			endMonth: "2027-06",
		});
		const { ids: _ids, ...seen } = await endingOf(id, "2027-04");
		const may = await expenseOfMonth(app, context, id, "2027-05");
		await updateExpense(app.repos, context, { ...may, amountCents: 150 });
		const input = { id, version: 1, fromMonth: "2027-04", seen };
		await expect(endExpenseSeries(app.repos, context, input)).rejects.toThrow(
			"Nada foi excluído",
		);
		expect(await monthsOf(id)).toHaveLength(6);
		const series = await app.repos.expenseSeries.findById(context.clinic.id, id);
		expect(series).toMatchObject({ version: 1, endMonth: "2027-06" });
	});

	it("counts as different the months that two changes in a row left behind", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
			endMonth: "2027-06",
		});
		const change = async (fromMonth: string, amountCents: number) => {
			const series = await app.repos.expenseSeries.findById(context.clinic.id, id);
			const input = { ...series, amountCents, fromMonth };
			await updateExpenseSeries(app.repos, context, input);
		};
		await change("2027-03", 200);
		await change("2027-05", 300);
		// February at 100, March and April at 200; the series is at 300.
		expect(await endingOf(id, "2027-02")).toMatchObject({ count: 5, different: 3 });
		expect(await endingOf(id, "2027-05")).toMatchObject({ count: 2, different: 0 });
	});

	it("does not read the expenses of another clinic", async () => {
		const id = await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
		});
		const other = await app.seedClinic("outra", "user-2");
		await expect(listOpenExpensesOfSeries(app.repos, other, { id })).rejects.toThrow(
			"não encontrada",
		);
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

describe("missingRecurring", () => {
	const TODAY = "2027-03-15";
	const missingIn = async (from: string, to: string) =>
		missingRecurring(
			await app.repos.expenseSeries.list(context.clinic.id),
			{ from, to },
			TODAY,
		);

	it("offers the December of the year, or the last month the app generates", async () => {
		await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
		});
		expect(await missingIn("2028-01", "2028-12")).toBeNull();
		expect(await missingIn("2029-01", "2029-12")).toEqual({
			extendTo: "2029-12",
			limit: null,
		});
		expect(await missingIn("2029-05", "2029-05")).toEqual({
			extendTo: "2029-12",
			limit: null,
		});
		const last = { extendTo: "2032-02", limit: "2032-02" };
		expect(await missingIn("2032-01", "2032-12")).toEqual(last);
		expect(await missingIn("2032-02", "2032-02")).toEqual({ ...last, limit: null });
		expect(await missingIn("2032-03", "2032-03")).toEqual({ ...last, extendTo: null });
		expect(await missingIn("2035-01", "2035-12")).toEqual({ ...last, extendTo: null });

		// What it offers is what "Gerar até" accepts, and nothing more is offered after.
		await extendExpenseSeries(app.repos, context, { until: "2032-02" });
		expect(await missingIn("2032-02", "2032-02")).toBeNull();
		expect(await missingIn("2032-01", "2032-12")).toEqual({ ...last, extendTo: null });
	});

	it("promises the whole period when nothing goes on past the last month generated", async () => {
		for (const endMonth of ["2032-01", "2032-02"]) {
			await seedRecurringExpense(app, context, {
				amountCents: 100,
				startMonth: "2027-01",
				endMonth,
			});
		}
		const complete = { extendTo: "2032-02", limit: null };
		expect(await missingIn("2032-01", "2032-12")).toEqual(complete);
		await extendExpenseSeries(app.repos, context, { until: "2032-02" });
		expect(await missingIn("2032-01", "2032-12")).toBeNull();

		await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
			endMonth: "2032-03",
		});
		expect(await missingIn("2032-01", "2032-12")).toEqual({
			...complete,
			limit: "2032-02",
		});
	});

	it("says nothing of one that ends before the period, or starts after it", async () => {
		await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2027-01",
			endMonth: "2029-06",
		});
		await seedRecurringExpense(app, context, {
			amountCents: 100,
			startMonth: "2031-01",
		});
		expect(await missingIn("2029-06", "2029-06")).not.toBeNull();
		expect(await missingIn("2029-07", "2029-07")).toBeNull();
		expect(await missingIn("2030-01", "2030-12")).toBeNull();
		expect(await missingIn("2031-01", "2031-12")).toEqual({
			extendTo: "2031-12",
			limit: null,
		});
	});
});
