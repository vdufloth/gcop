import type { IsoDate, YearMonth } from "../domain/dates.ts";
import type { Cents } from "../domain/money.ts";

export interface NewExpense {
	id: string;
	description: string;
	categoryId: string;
	amountCents: Cents;
	dueDate: IsoDate;
	paidDate: IsoDate | null;
	/** The recurring expense it belongs to, and which month of it; both or neither. */
	seriesId: string | null;
	seriesMonth: YearMonth | null;
	notes: string | null;
}

/** An expense as stored; `version` starts at 1 and grows on every change. */
export interface Expense extends NewExpense {
	version: number;
}

export type ExpenseChanges = Partial<
	Pick<
		Expense,
		"description" | "categoryId" | "amountCents" | "dueDate" | "paidDate" | "notes"
	>
>;

export interface DateRange {
	from: IsoDate;
	to: IsoDate;
}

export interface ExpenseRepository {
	/** Due between the two dates (inclusive), by due date then description. */
	listByDueDate(clinicId: string, range: DateRange): Promise<Expense[]>;
	/** Paid between the two dates (inclusive), by paid date. */
	listByPaidDate(clinicId: string, range: DateRange): Promise<Expense[]>;
	/** Not paid and due before `date`, oldest first. */
	listUnpaidDueBefore(clinicId: string, date: IsoDate): Promise<Expense[]>;
	/** Every expense of a recurring expense, by month. */
	listOfSeries(clinicId: string, seriesId: string): Promise<Expense[]>;
	findById(clinicId: string, expenseId: string): Promise<Expense | null>;
	/** Stores at version 1. An id already in use is refused with a `DomainError`. */
	insert(clinicId: string, expense: NewExpense): Promise<void>;
	/**
	 * Writes only if the expense is still at `expectedVersion`, and moves it to
	 * the next one. False: nothing was written.
	 */
	update(
		clinicId: string,
		expenseId: string,
		changes: ExpenseChanges,
		expectedVersion: number,
	): Promise<boolean>;
	delete(clinicId: string, expenseId: string): Promise<void>;
	/** Whether the clinic has any expense at all. */
	hasAny(clinicId: string): Promise<boolean>;
}
