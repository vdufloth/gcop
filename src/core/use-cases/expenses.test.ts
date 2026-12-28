import { beforeEach, describe, expect, it } from "vitest";
import { categoryNamed, seedExpense } from "../../test-support/expense-fixtures.ts";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { newId } from "../domain/id.ts";
import type { ClinicContext } from "./context.ts";
import { setExpenseCategoryActive } from "./expense-categories.ts";
import {
	createExpense,
	deleteExpense,
	listExpenses,
	payExpense,
	unpayExpense,
	updateExpense,
} from "./expenses.ts";
import { getMonthlySummary } from "./summaries.ts";

let app: TestApp;
let context: ClinicContext;
let rent: string;

beforeEach(async () => {
	app = createTestApp();
	context = await app.seedClinic("exemplo", "user-1");
	rent = await categoryNamed(app, context, "Aluguel e condomínio");
});

const base = () => ({
	description: "Conserto",
	categoryId: rent,
	amountCents: 45_000,
	dueDate: "2027-03-20",
});

describe("createExpense", () => {
	it("records an expense once per id", async () => {
		const id = newId();
		await createExpense(app.repos, context, { id, ...base() });
		await createExpense(app.repos, context, { id, ...base(), amountCents: 1 });
		const march = await listExpenses(app.repos, context, { month: "2027-03" });
		expect(march.expenses).toHaveLength(1);
		expect(march.expenses[0]).toMatchObject({
			amountCents: 45_000,
			status: "due",
			categoryName: "Aluguel e condomínio",
			groupName: "Ocupação",
			groupKind: "result",
			series: null,
		});
	});

	it("can be paid already, but not in the future", async () => {
		await createExpense(app.repos, context, { ...base(), paidDate: "2027-03-15" });
		await expect(
			createExpense(app.repos, context, { ...base(), paidDate: "2027-03-16" }),
		).rejects.toThrow(
			"A data do pagamento deve ficar entre 01/01/2000 e hoje (15/03/2027).",
		);
	});

	it("refuses a missing, foreign or inactive category", async () => {
		await expect(
			createExpense(app.repos, context, { ...base(), categoryId: "" }),
		).rejects.toThrow("Escolha a categoria.");
		const other = await app.seedClinic("outra", "user-2");
		const foreign = await categoryNamed(app, other, "Aluguel e condomínio");
		await expect(
			createExpense(app.repos, context, { ...base(), categoryId: foreign }),
		).rejects.toThrow("Categoria não encontrada.");
		await setExpenseCategoryActive(app.repos, context, { id: rent, active: false });
		await expect(createExpense(app.repos, context, base())).rejects.toThrow(
			"Esta categoria está inativa. Escolha outra.",
		);
	});
});

describe("an expense of zero", () => {
	/** As recorded before zero was refused. */
	async function seedZero(): Promise<string> {
		const id = newId();
		await app.repos.expenses.insert(context.clinic.id, {
			...base(),
			id,
			amountCents: 0,
			paidDate: null,
			seriesId: null,
			seriesMonth: null,
			notes: null,
		});
		return id;
	}

	it("is refused when new", async () => {
		await expect(
			createExpense(app.repos, context, { ...base(), amountCents: 0 }),
		).rejects.toThrow("O valor da despesa deve ser maior que zero.");
	});

	it("can still be edited and paid without another amount when recorded before", async () => {
		const id = await seedZero();
		const input = { ...base(), id, version: 1, description: "Doação", amountCents: 0 };
		await updateExpense(app.repos, context, input);
		await payExpense(app.repos, context, {
			id,
			version: 2,
			paidDate: "2027-03-15",
			amountCents: 0,
		});
		const { expenses } = await listExpenses(app.repos, context);
		expect(expenses).toMatchObject([
			{ description: "Doação", amountCents: 0, status: "paid" },
		]);
	});
});

describe("paying", () => {
	it("pays with the amount actually paid, and undoes it", async () => {
		const id = await seedExpense(app, context, {
			amountCents: 10_000,
			dueDate: "2027-03-01",
		});
		const [overdue] = (await listExpenses(app.repos, context)).expenses;
		expect(overdue?.status).toBe("overdue");
		await payExpense(app.repos, context, {
			id,
			version: 1,
			paidDate: "2027-03-05",
			amountCents: 10_500,
		});
		const [paid] = (await listExpenses(app.repos, context)).expenses;
		expect(paid).toMatchObject({
			status: "paid",
			paidDate: "2027-03-05",
			amountCents: 10_500,
		});
		await expect(unpayExpense(app.repos, context, { id, version: 1 })).rejects.toThrow(
			"Este registro foi alterado em outra tela.",
		);
		await unpayExpense(app.repos, context, { id, version: 2 });
		const [again] = (await listExpenses(app.repos, context)).expenses;
		expect(again).toMatchObject({ status: "overdue", paidDate: null, version: 3 });
	});
});

describe("listExpenses", () => {
	it("tells how much of the total the Resumo's profit leaves out", async () => {
		await seedExpense(app, context, { amountCents: 1000, dueDate: "2027-03-10" });
		await seedExpense(app, context, {
			category: "Impostos sobre a receita",
			amountCents: 300,
			dueDate: "2027-03-20",
		});
		const { totals } = await listExpenses(app.repos, context);
		expect(totals).toMatchObject({ totalCents: 1300, cashOnlyCents: 300 });
		const resumo = await getMonthlySummary(app.repos, context, { month: "2027-03" });
		expect(resumo.expensesCents).toBe(1000);
	});

	it("totals the month and counts what is overdue in other months", async () => {
		await seedExpense(app, context, { amountCents: 1000, dueDate: "2027-01-10" });
		await seedExpense(app, context, { amountCents: 2000, dueDate: "2027-02-10" });
		await seedExpense(app, context, {
			amountCents: 3000,
			dueDate: "2027-03-10",
			paidDate: "2027-03-10",
		});
		await seedExpense(app, context, { amountCents: 4000, dueDate: "2027-03-30" });
		const march = await listExpenses(app.repos, context);
		expect(march.totals).toEqual({
			count: 2,
			totalCents: 7000,
			paidCents: 3000,
			openCents: 4000,
			cashOnlyCents: 0,
		});
		expect(march.overdueElsewhere).toEqual({
			count: 2,
			totalCents: 3000,
			oldestMonth: "2027-01",
		});
		expect(march.chart.map((group) => group.name)).toContain("Impostos");
	});

	it("lists a month as the cash flow counts it: paid in it, or unpaid and due ahead", async () => {
		await seedExpense(app, context, {
			description: "Paga depois",
			amountCents: 1000,
			dueDate: "2027-02-25",
			paidDate: "2027-03-02",
		});
		await seedExpense(app, context, {
			description: "Vence agora",
			amountCents: 2000,
			dueDate: "2027-03-20",
		});
		await seedExpense(app, context, {
			description: "Vence em abril",
			amountCents: 3000,
			dueDate: "2027-04-10",
		});

		const march = await listExpenses(app.repos, context, {
			month: "2027-03",
			basis: "cash",
		});
		const april = await listExpenses(app.repos, context, {
			month: "2027-04",
			basis: "cash",
		});

		expect(march.basis).toBe("cash");
		expect(march.expenses.map((expense) => expense.description)).toEqual([
			"Paga depois",
		]);
		expect(april.expenses.map((expense) => expense.description)).toEqual([
			"Vence em abril",
		]);
	});

	it("shows nothing of another clinic", async () => {
		await seedExpense(app, context, { amountCents: 1000, dueDate: "2027-03-10" });
		const other = await app.seedClinic("outra", "user-2");
		const theirs = await listExpenses(app.repos, other);
		expect(theirs.expenses).toEqual([]);
		expect(theirs.overdueElsewhere.count).toBe(0);
	});
});

describe("updateExpense and deleteExpense", () => {
	it("edits with the version read and deletes", async () => {
		const id = await seedExpense(app, context, {
			amountCents: 1000,
			dueDate: "2027-03-10",
		});
		await updateExpense(app.repos, context, {
			id,
			version: 1,
			...base(),
			notes: "trocado",
		});
		const [edited] = (await listExpenses(app.repos, context)).expenses;
		expect(edited).toMatchObject({
			description: "Conserto",
			notes: "trocado",
			version: 2,
		});
		await expect(
			updateExpense(app.repos, context, { id, version: 1, ...base() }),
		).rejects.toThrow("Este registro foi alterado em outra tela.");
		await deleteExpense(app.repos, context, { id });
		expect((await listExpenses(app.repos, context)).expenses).toEqual([]);
	});
});
