import { and, eq } from "drizzle-orm";
import type { ExpenseSeriesRepository } from "../../../core/ports/expense-series.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { expenseSeries } from "../schema.ts";

const columns = {
	id: expenseSeries.id,
	description: expenseSeries.description,
	categoryId: expenseSeries.categoryId,
	amountCents: expenseSeries.amountCents,
	dueDay: expenseSeries.dueDay,
	startMonth: expenseSeries.startMonth,
	endMonth: expenseSeries.endMonth,
	generatedUntil: expenseSeries.generatedUntil,
	notes: expenseSeries.notes,
	version: expenseSeries.version,
};

function byId(clinicId: string, seriesId: string) {
	return and(eq(expenseSeries.clinicId, clinicId), eq(expenseSeries.id, seriesId));
}

export function createExpenseSeriesRepository(db: Db): ExpenseSeriesRepository {
	return {
		async list(clinicId) {
			return db
				.select(columns)
				.from(expenseSeries)
				.where(eq(expenseSeries.clinicId, clinicId));
		},
		async findById(clinicId, seriesId) {
			const [row] = await db
				.select(columns)
				.from(expenseSeries)
				.where(byId(clinicId, seriesId));
			return row ?? null;
		},
		async insert(clinicId, series) {
			await rejecting(
				"unique",
				"Esta despesa recorrente já foi gravada. Recarregue a página para conferir.",
				() => db.insert(expenseSeries).values({ ...series, clinicId, version: 1 }),
			);
		},
		async update(clinicId, seriesId, changes, expectedVersion) {
			const saved = await db
				.update(expenseSeries)
				.set({ ...changes, version: expectedVersion + 1 })
				.where(
					and(byId(clinicId, seriesId), eq(expenseSeries.version, expectedVersion)),
				)
				.returning({ id: expenseSeries.id });
			return saved.length > 0;
		},
	};
}
