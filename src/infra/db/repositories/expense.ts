import { and, asc, between, eq, isNull, lt } from "drizzle-orm";
import type { Expense, ExpenseRepository } from "../../../core/ports/expense.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { expenses } from "../schema.ts";

const columns = {
	id: expenses.id,
	description: expenses.description,
	categoryId: expenses.categoryId,
	amountCents: expenses.amountCents,
	dueDate: expenses.dueDate,
	paidDate: expenses.paidDate,
	seriesId: expenses.seriesId,
	seriesMonth: expenses.seriesMonth,
	notes: expenses.notes,
	version: expenses.version,
};

function byId(clinicId: string, expenseId: string) {
	return and(eq(expenses.clinicId, clinicId), eq(expenses.id, expenseId));
}

export function createExpenseRepository(db: Db): ExpenseRepository {
	const select = () => db.select(columns).from(expenses);
	return {
		async listByDueDate(clinicId, range) {
			return select()
				.where(
					and(
						eq(expenses.clinicId, clinicId),
						between(expenses.dueDate, range.from, range.to),
					),
				)
				.orderBy(asc(expenses.dueDate), asc(expenses.description), asc(expenses.id));
		},
		async listByPaidDate(clinicId, range) {
			return select()
				.where(
					and(
						eq(expenses.clinicId, clinicId),
						between(expenses.paidDate, range.from, range.to),
					),
				)
				.orderBy(asc(expenses.paidDate), asc(expenses.id));
		},
		async listUnpaidDueBefore(clinicId, date) {
			return select()
				.where(
					and(
						eq(expenses.clinicId, clinicId),
						isNull(expenses.paidDate),
						lt(expenses.dueDate, date),
					),
				)
				.orderBy(asc(expenses.dueDate), asc(expenses.id));
		},
		async listOfSeries(clinicId, seriesId) {
			return select()
				.where(and(eq(expenses.clinicId, clinicId), eq(expenses.seriesId, seriesId)))
				.orderBy(asc(expenses.seriesMonth));
		},
		async findById(clinicId, expenseId) {
			const [row] = await select().where(byId(clinicId, expenseId));
			return (row as Expense | undefined) ?? null;
		},
		async insert(clinicId, expense) {
			await rejecting(
				"unique",
				"Esta despesa já foi gravada. Recarregue a página para conferir.",
				() => db.insert(expenses).values({ ...expense, clinicId, version: 1 }),
			);
		},
		async update(clinicId, expenseId, changes, expectedVersion) {
			const saved = await db
				.update(expenses)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(and(byId(clinicId, expenseId), eq(expenses.version, expectedVersion)))
				.returning({ id: expenses.id });
			return saved.length > 0;
		},
		async delete(clinicId, expenseId) {
			await db.delete(expenses).where(byId(clinicId, expenseId));
		},
		async hasAny(clinicId) {
			const [row] = await db
				.select({ id: expenses.id })
				.from(expenses)
				.where(eq(expenses.clinicId, clinicId))
				.limit(1);
			return row !== undefined;
		},
	};
}
