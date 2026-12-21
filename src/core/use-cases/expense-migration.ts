import { kindByCategory, MIGRATED_GROUP } from "../domain/chart-of-accounts.ts";
import {
	addMonths,
	firstDayOf,
	type IsoDate,
	lastDayOf,
	monthOf,
	type YearMonth,
	yearOf,
} from "../domain/dates.ts";
import { resultExpensesIn } from "../domain/expense.ts";
import { seriesHorizon } from "../domain/expense-series.ts";
import { type FixedCost, totalFixedCosts } from "../domain/fixed-cost.ts";
import {
	convertFixedCosts,
	type FixedCostConversion,
} from "../domain/fixed-cost-conversion.ts";
import { newId } from "../domain/id.ts";
import { searchKey } from "../domain/text.ts";
import type { Clinic, Repositories } from "../ports/index.ts";
import { seedDefaultChart } from "./expense-categories.ts";

/*
 * Phase 11 (temporary): the old fixed costs become expenses. Removed with
 * the `fixed_costs` tables (docs/ai/roadmap.md, 11c).
 */

type Tx = Pick<Repositories, "expenses" | "expenseSeries" | "chartOfAccounts">;

/** The ids the written records take; the import derives them from the row. */
export interface ConversionIds {
	series(sourceId: string): Promise<string> | string;
	expense(sourceId: string, month: YearMonth): Promise<string> | string;
}

export const NEW_IDS: ConversionIds = { series: () => newId(), expense: () => newId() };

/**
 * The options of `convertFixedCosts` for a clinic whose today is `today`.
 * A cost without a first month counted "since always": it starts at the
 * earliest month the clinic's costs know of (a first month or a typed
 * amount), and never after January of this year. Read from the data, not the
 * clock alone, so a conversion that runs in January keeps last year.
 */
export function conversionOptions(today: IsoDate, costs: readonly FixedCost[] = []) {
	const currentMonth = monthOf(today);
	let openStart = `${yearOf(currentMonth)}-01` as YearMonth;
	for (const cost of costs) {
		const months = [cost.activeFrom, ...cost.overrides.keys()];
		for (const month of months) {
			if (month && month < openStart) openStart = month;
		}
	}
	return { currentMonth, horizon: seriesHorizon(currentMonth), openStart };
}

/** The name a migrated category takes when its own is a "só no caixa" category. */
export function migratedCategoryName(name: string): string {
	return `${name} (custo fixo)`;
}

/**
 * The id of each category name: an existing category of the same name (case
 * and accents ignored) whose group counts in the result, or a new one in the
 * group of migrated categories (created when needed, counting in the result).
 * A name taken by a "só no caixa" category becomes "<nome> (custo fixo)":
 * a fixed cost always came off the profit, and must go on doing so.
 */
async function categoryIds(
	tx: Tx,
	clinicId: string,
	names: readonly string[],
): Promise<Map<string, string>> {
	const [existing, groups] = await Promise.all([
		tx.chartOfAccounts.listCategories(clinicId),
		tx.chartOfAccounts.listGroups(clinicId),
	]);
	const kindOf = kindByCategory(groups, existing);
	const byKey = new Map(
		existing.map((category) => [searchKey(category.name), category.id]),
	);
	const ids = new Map<string, string>();
	let groupId: string | null = null;
	for (const name of names) {
		let own = name;
		let found = byKey.get(searchKey(own));
		if (found && kindOf(found) === "cash_only") {
			own = migratedCategoryName(name);
			found = byKey.get(searchKey(own));
		}
		if (found && kindOf(found) !== "cash_only") {
			ids.set(name, found);
			continue;
		}
		groupId ??= await migratedGroup(tx, clinicId);
		const id = newId();
		await tx.chartOfAccounts.insertCategory(clinicId, {
			id,
			groupId,
			name: own,
			active: true,
		});
		byKey.set(searchKey(own), id);
		ids.set(name, id);
	}
	return ids;
}

async function migratedGroup(tx: Tx, clinicId: string): Promise<string> {
	const groups = await tx.chartOfAccounts.listGroups(clinicId);
	const found = groups.find(
		(group) => searchKey(group.name) === searchKey(MIGRATED_GROUP),
	);
	if (found) return found.id;
	const id = newId();
	const last = Math.max(0, ...groups.map((group) => group.sortOrder));
	await tx.chartOfAccounts.insertGroup(clinicId, {
		id,
		name: MIGRATED_GROUP,
		kind: "result",
		sortOrder: last + 1,
		active: true,
	});
	return id;
}

/**
 * Writes a conversion: categories, recurring expenses and expenses. Runs
 * inside the caller's transaction. Answers how many of each were written.
 */
export async function writeConversion(
	tx: Tx,
	clinicId: string,
	conversion: FixedCostConversion,
	ids: ConversionIds = NEW_IDS,
): Promise<{ series: number; expenses: number }> {
	const categories = await categoryIds(tx, clinicId, conversion.categories);
	const categoryOf = (name: string) => categories.get(name) as string;
	const seriesIds = new Map<string, string>();
	for (const series of conversion.series) {
		const { sourceId, category, ...fields } = series;
		const id = await ids.series(sourceId);
		seriesIds.set(sourceId, id);
		await tx.expenseSeries.insert(clinicId, {
			id,
			...fields,
			categoryId: categoryOf(category),
			notes: null,
		});
	}
	for (const expense of conversion.expenses) {
		const seriesId = expense.inSeries
			? (seriesIds.get(expense.sourceId) ?? null)
			: null;
		await tx.expenses.insert(clinicId, {
			id: await ids.expense(expense.sourceId, expense.month),
			description: expense.description,
			categoryId: categoryOf(expense.category),
			amountCents: expense.amountCents,
			dueDate: expense.dueDate,
			paidDate: expense.paidDate,
			seriesId,
			seriesMonth: seriesId === null ? null : expense.month,
			notes: null,
		});
	}
	return { series: conversion.series.length, expenses: conversion.expenses.length };
}

export interface ClinicMigration {
	chartSeeded: boolean;
	/** Null: nothing to convert (no fixed costs, or expenses already there). */
	converted: { series: number; expenses: number } | null;
}

/**
 * Brings one clinic to phase 11: the default chart of accounts when it has
 * none, and its fixed costs as expenses when it has fixed costs and no
 * expense yet. Months before `today`'s come out paid on their due date (the
 * last day of the month). All of it in one transaction; running it again
 * does nothing.
 *
 * Example: `migrateClinicToExpenses(repos, clinic, "2026-12-21")`.
 */
export async function migrateClinicToExpenses(
	repos: Pick<Repositories, "transaction">,
	clinic: Pick<Clinic, "id">,
	today: IsoDate,
): Promise<ClinicMigration> {
	return repos.transaction(async (tx) => {
		const hadChart = (await tx.chartOfAccounts.listGroups(clinic.id)).length > 0;
		await seedDefaultChart(tx, clinic.id);
		const costs = await tx.fixedCosts.list(clinic.id);
		const started =
			(await tx.expenses.hasAny(clinic.id)) ||
			(await tx.expenseSeries.list(clinic.id)).length > 0;
		if (costs.length === 0 || started)
			return { chartSeeded: !hadChart, converted: null };
		const conversion = convertFixedCosts(costs, conversionOptions(today, costs));
		const converted = await writeConversion(tx, clinic.id, conversion);
		return { chartSeeded: !hadChart, converted };
	});
}

export interface MonthCheck {
	month: YearMonth;
	equal: boolean;
}

/**
 * Checks a converted clinic: for every month from its first fixed cost (or
 * January of this year) to the horizon, whether the old fixed costs add up to
 * what the Resumo now counts as expenses. Only "equal" or not leaves here,
 * never an amount. Writes nothing.
 *
 * Example: `verifyExpenseMigration(repos, clinic, "2026-12-21")` → `[{ month: "2026-01", equal: true }, …]`.
 */
export async function verifyExpenseMigration(
	repos: Pick<Repositories, "fixedCosts" | "expenses" | "chartOfAccounts">,
	clinic: Pick<Clinic, "id">,
	today: IsoDate,
): Promise<MonthCheck[]> {
	const costs = await repos.fixedCosts.list(clinic.id);
	const { openStart: first, horizon } = conversionOptions(today, costs);
	const [expenses, groups, categories] = await Promise.all([
		repos.expenses.listByDueDate(clinic.id, {
			from: firstDayOf(first),
			to: lastDayOf(horizon),
		}),
		repos.chartOfAccounts.listGroups(clinic.id),
		repos.chartOfAccounts.listCategories(clinic.id),
	]);
	const kindOf = kindByCategory(groups, categories);
	const checks: MonthCheck[] = [];
	for (let month = first; month <= horizon; month = addMonths(month, 1)) {
		checks.push({
			month,
			equal:
				totalFixedCosts(costs, month) === resultExpensesIn(expenses, month, kindOf),
		});
	}
	return checks;
}
