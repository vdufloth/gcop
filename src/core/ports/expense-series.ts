import type { YearMonth } from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";

export interface NewExpenseSeries {
	id: string;
	description: string;
	categoryId: string;
	amountCents: Cents;
	/** 1 to 31; past the end of a month, its last day (`dueDateIn`). */
	dueDay: number;
	startMonth: YearMonth;
	/** Null: no end. */
	endMonth: YearMonth | null;
	/** The last month whose expense was generated. */
	generatedUntil: YearMonth;
	notes: string | null;
}

/** A recurring expense as stored; `version` grows on every change. */
export interface ExpenseSeries extends NewExpenseSeries {
	version: number;
}

export type ExpenseSeriesChanges = Partial<Omit<NewExpenseSeries, "id">>;

export interface ExpenseSeriesRepository {
	/** Every recurring expense of the clinic, ended or not. */
	list(clinicId: string): Promise<ExpenseSeries[]>;
	findById(clinicId: string, seriesId: string): Promise<ExpenseSeries | null>;
	/** Stores at version 1. An id already in use is refused with a `DomainError`. */
	insert(clinicId: string, series: NewExpenseSeries): Promise<void>;
	/** Like `ExpenseRepository.update`: false when the version moved on. */
	update(
		clinicId: string,
		seriesId: string,
		changes: ExpenseSeriesChanges,
		expectedVersion: number,
	): Promise<boolean>;
}
