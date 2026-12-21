import type { ExpenseGroupKind } from "../domain/chart-of-accounts.ts";

/** First level of the chart of accounts (Pessoal, Ocupação, Impostos...). */
export interface ExpenseGroup {
	id: string;
	name: string;
	kind: ExpenseGroupKind;
	sortOrder: number;
	active: boolean;
}

/** Second level: what each expense is labelled with. */
export interface ExpenseCategory {
	id: string;
	groupId: string;
	name: string;
	active: boolean;
}

/** The chart of accounts: groups and their categories, one aggregate. */
export interface ChartOfAccountsRepository {
	/** Every group of the clinic, active or not, by sort order then name. */
	listGroups(clinicId: string): Promise<ExpenseGroup[]>;
	/** Every category of the clinic, active or not, by name. */
	listCategories(clinicId: string): Promise<ExpenseCategory[]>;
	findGroup(clinicId: string, groupId: string): Promise<ExpenseGroup | null>;
	findCategory(clinicId: string, categoryId: string): Promise<ExpenseCategory | null>;
	/** Rejects a group name the clinic already uses (case and accents ignored). */
	insertGroup(clinicId: string, group: ExpenseGroup): Promise<void>;
	updateGroup(
		clinicId: string,
		groupId: string,
		changes: Partial<Omit<ExpenseGroup, "id">>,
	): Promise<void>;
	/** Rejects a category name the clinic already uses (case and accents ignored). */
	insertCategory(clinicId: string, category: ExpenseCategory): Promise<void>;
	updateCategory(
		clinicId: string,
		categoryId: string,
		changes: Partial<Omit<ExpenseCategory, "id">>,
	): Promise<void>;
}
