import type { YearMonth } from "../domain/dates.ts";
import type { FixedCost } from "../domain/fixed-cost.ts";
import type { Cents } from "../domain/money.ts";

export interface NewFixedCost {
	id: string;
	description: string;
	/** Free text ("Aluguel", "Pessoal"); the screen suggests the ones in use. */
	category: string | null;
	/** Standard monthly amount; null when the cost has no standard value. */
	defaultCents: Cents | null;
	activeFrom: YearMonth | null;
	activeUntil: YearMonth | null;
}

/** What an edit may change. Month amounts are set apart, one month at a time. */
export type FixedCostChanges = Omit<NewFixedCost, "id">;

/**
 * A fixed cost as stored, with the amounts typed for specific months.
 * `version` starts at 1 and grows by one on every edit of the item itself
 * (typing a month amount does not move it).
 */
export interface FixedCostRecord extends FixedCost, NewFixedCost {
	version: number;
}

export interface NewFixedCostOverride {
	id: string;
	fixedCostId: string;
	month: YearMonth;
	amountCents: Cents;
}

export interface FixedCostRepository {
	/** Every fixed cost of the clinic, ended or not, with all its month amounts. */
	list(clinicId: string): Promise<FixedCostRecord[]>;
	findById(clinicId: string, fixedCostId: string): Promise<FixedCostRecord | null>;
	/**
	 * Stores a new item at version 1. An id already in use (by this clinic or
	 * any other) is refused with a `DomainError`.
	 */
	insert(clinicId: string, cost: NewFixedCost): Promise<void>;
	/**
	 * Writes the changes only if the item is still at `expectedVersion`, and
	 * moves it to the next one. False: nothing was written (someone else edited).
	 */
	update(
		clinicId: string,
		fixedCostId: string,
		changes: Partial<FixedCostChanges>,
		expectedVersion: number,
	): Promise<boolean>;
	/** Removes the item and, with it, its month amounts. */
	delete(clinicId: string, fixedCostId: string): Promise<void>;
	/** The amount typed for one month; that month must have none yet. */
	insertOverride(clinicId: string, override: NewFixedCostOverride): Promise<void>;
	/**
	 * Hands the amounts typed for `fromMonth` and later over to another item of
	 * the clinic (the successor of a split, see `updateFixedCost`).
	 */
	moveOverrides(
		clinicId: string,
		move: { fromCostId: string; toCostId: string; fromMonth: YearMonth },
	): Promise<void>;
	/** Removes the amounts typed for `fromMonth` up to `untilMonth`, both inclusive. */
	deleteOverrides(
		clinicId: string,
		fixedCostId: string,
		months: { from: YearMonth; until: YearMonth },
	): Promise<void>;
}
