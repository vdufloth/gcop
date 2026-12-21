import type { YearMonth } from "../core/domain/dates.ts";
import type { Cents } from "../core/domain/money.ts";
import type { ClinicContext } from "../core/use-cases/context.ts";
import { createExpenseSeries } from "../core/use-cases/expense-series.ts";
import { createExpense } from "../core/use-cases/expenses.ts";
import type { TestApp } from "./test-app.ts";

/**
 * The id of a category of the clinic's chart (the default chart has
 * "Aluguel e condomínio", "Internet e telefone", "Impostos sobre a receita"...).
 *
 * Example: `await categoryNamed(app, context, "Aluguel e condomínio")`.
 */
export async function categoryNamed(
	app: TestApp,
	context: ClinicContext,
	name: string,
): Promise<string> {
	const categories = await app.repos.chartOfAccounts.listCategories(context.clinic.id);
	const found = categories.find((category) => category.name === name);
	if (!found) throw new Error(`No category ${name}`);
	return found.id;
}

/**
 * A recurring expense due on day 10, from `startMonth` (to `endMonth`, or
 * up to the horizon); answers its id.
 */
export async function seedRecurringExpense(
	app: TestApp,
	context: ClinicContext,
	fields: {
		description?: string;
		category?: string;
		amountCents: Cents;
		startMonth: YearMonth;
		endMonth?: YearMonth;
	},
): Promise<string> {
	const { id } = await createExpenseSeries(app.repos, context, {
		description: fields.description ?? "Aluguel Exemplo",
		categoryId: await categoryNamed(
			app,
			context,
			fields.category ?? "Aluguel e condomínio",
		),
		amountCents: fields.amountCents,
		dueDay: 10,
		startMonth: fields.startMonth,
		endMonth: fields.endMonth ?? null,
	});
	return id;
}

/** A one-off expense due on `dueDate`; answers its id. */
export async function seedExpense(
	app: TestApp,
	context: ClinicContext,
	fields: {
		description?: string;
		category?: string;
		amountCents: Cents;
		dueDate: string;
		paidDate?: string;
	},
): Promise<string> {
	const { id } = await createExpense(app.repos, context, {
		description: fields.description ?? "Despesa Exemplo",
		categoryId: await categoryNamed(app, context, fields.category ?? "Outras despesas"),
		amountCents: fields.amountCents,
		dueDate: fields.dueDate,
		paidDate: fields.paidDate ?? null,
	});
	return id;
}

/** The expense of a recurring expense in one month. */
export async function expenseOfMonth(
	app: TestApp,
	context: ClinicContext,
	seriesId: string,
	month: YearMonth,
) {
	const all = await app.repos.expenses.listOfSeries(context.clinic.id, seriesId);
	const found = all.find((expense) => expense.seriesMonth === month);
	if (!found) throw new Error(`No expense in ${month}`);
	return found;
}
