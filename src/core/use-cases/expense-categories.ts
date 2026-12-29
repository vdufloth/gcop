import { z } from "zod";
import {
	DEFAULT_CHART,
	EXPENSE_GROUP_KINDS,
	type ExpenseGroupKind,
} from "../domain/chart-of-accounts.ts";
import { newId } from "../domain/id.ts";
import type { ExpenseCategory, ExpenseGroup, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { activeFlag, recordId, recordName, requiredId } from "./shared.ts";

type WriteRepos = Pick<Repositories, "transaction">;
type ChartRepos = Pick<Repositories, "chartOfAccounts">;

const GROUP_NOT_FOUND = "Grupo não encontrado.";
const CATEGORY_NOT_FOUND = "Categoria não encontrada.";

const groupKind = z.enum(
	EXPENSE_GROUP_KINDS as [ExpenseGroupKind, ...ExpenseGroupKind[]],
	{
		error: "Escolha se o grupo entra no resultado.",
	},
);

export const createExpenseGroupInput = z.object({ name: recordName, kind: groupKind });
export const updateExpenseGroupInput = createExpenseGroupInput.extend({ id: recordId });
export const setExpenseGroupActiveInput = z.object({
	id: recordId,
	active: activeFlag,
});
export const createExpenseCategoryInput = z.object({
	name: recordName,
	groupId: requiredId("Escolha o grupo."),
});
export const updateExpenseCategoryInput = createExpenseCategoryInput.extend({
	id: recordId,
});
export const setExpenseCategoryActiveInput = z.object({
	id: recordId,
	active: activeFlag,
});

export type CreateExpenseGroupInput = z.input<typeof createExpenseGroupInput>;
export type UpdateExpenseGroupInput = z.input<typeof updateExpenseGroupInput>;
export type SetExpenseGroupActiveInput = z.input<typeof setExpenseGroupActiveInput>;
export type CreateExpenseCategoryInput = z.input<typeof createExpenseCategoryInput>;
export type UpdateExpenseCategoryInput = z.input<typeof updateExpenseCategoryInput>;
export type SetExpenseCategoryActiveInput = z.input<
	typeof setExpenseCategoryActiveInput
>;

export interface ChartGroup extends ExpenseGroup {
	/** Its categories, active or not, by name. */
	categories: ExpenseCategory[];
}

/** The chart of accounts: groups in their order, each with its categories. */
export interface ChartOfAccounts {
	groups: ChartGroup[];
}

/** Groups in their order, each with its categories by name (the repository's order). */
export function chartOf(
	groups: ExpenseGroup[],
	categories: ExpenseCategory[],
): ChartGroup[] {
	return groups.map((group) => ({
		...group,
		categories: categories.filter((category) => category.groupId === group.id),
	}));
}

/**
 * The clinic's chart of accounts, everything included (the settings screen
 * shows inactive items too; pickers filter by `active`).
 */
export async function listChartOfAccounts(
	repos: ChartRepos,
	context: ClinicContext,
): Promise<ChartOfAccounts> {
	const clinicId = context.clinic.id;
	const [groups, categories] = await Promise.all([
		repos.chartOfAccounts.listGroups(clinicId),
		repos.chartOfAccounts.listCategories(clinicId),
	]);
	return { groups: chartOf(groups, categories) };
}

/**
 * Writes `DEFAULT_CHART` for a clinic that has no group yet; a clinic that has
 * one keeps what it has. Answers whether it wrote it. Runs inside the caller's
 * transaction.
 *
 * Example: `await seedDefaultChart(tx, clinic.id)` right after creating the clinic.
 */
export async function seedDefaultChart(
	repos: ChartRepos,
	clinicId: string,
): Promise<boolean> {
	const existing = await repos.chartOfAccounts.listGroups(clinicId);
	if (existing.length > 0) return false;
	for (const [index, group] of DEFAULT_CHART.entries()) {
		const groupId = newId();
		await repos.chartOfAccounts.insertGroup(clinicId, {
			id: groupId,
			name: group.name,
			kind: group.kind,
			sortOrder: index + 1,
			active: true,
		});
		for (const name of group.categories) {
			await repos.chartOfAccounts.insertCategory(clinicId, {
				id: newId(),
				groupId,
				name,
				active: true,
			});
		}
	}
	return true;
}

async function findGroup(repos: ChartRepos, clinicId: string, id: string) {
	const group = await repos.chartOfAccounts.findGroup(clinicId, id);
	if (!group) throw new DomainError("not_found", GROUP_NOT_FOUND);
	return group;
}

async function findCategory(repos: ChartRepos, clinicId: string, id: string) {
	const category = await repos.chartOfAccounts.findCategory(clinicId, id);
	if (!category) throw new DomainError("not_found", CATEGORY_NOT_FOUND);
	return category;
}

/** A new group goes last. A name already in use is refused by the repository. */
export async function createExpenseGroup(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const input = createExpenseGroupInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const id = newId();
	await repos.transaction(async (tx) => {
		const groups = await tx.chartOfAccounts.listGroups(clinicId);
		const last = Math.max(0, ...groups.map((group) => group.sortOrder));
		await tx.chartOfAccounts.insertGroup(clinicId, {
			id,
			...input,
			sortOrder: last + 1,
			active: true,
		});
	});
	return { id };
}

/**
 * Renames a group or changes whether it counts in the result. Changing the
 * kind moves its expenses in or out of the Resumo's net profit in every
 * month, past ones included: the screen warns before saving.
 */
export async function updateExpenseGroup(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, ...changes } = updateExpenseGroupInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		await findGroup(tx, clinicId, id);
		await tx.chartOfAccounts.updateGroup(clinicId, id, changes);
	});
}

/** An inactive group leaves the pickers; its expenses stay where they are. */
export async function setExpenseGroupActive(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, active } = setExpenseGroupActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		await findGroup(tx, clinicId, id);
		await tx.chartOfAccounts.updateGroup(clinicId, id, { active });
	});
}

async function assertActiveGroup(repos: ChartRepos, clinicId: string, groupId: string) {
	const group = await repos.chartOfAccounts.findGroup(clinicId, groupId);
	if (!group) throw new DomainError("invalid", GROUP_NOT_FOUND);
	if (!group.active) throw new DomainError("invalid", "Este grupo está inativo.");
}

/** Category names are unique in the whole clinic, not only in their group. */
export async function createExpenseCategory(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const input = createExpenseCategoryInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const id = newId();
	await repos.transaction(async (tx) => {
		await assertActiveGroup(tx, clinicId, input.groupId);
		await tx.chartOfAccounts.insertCategory(clinicId, { id, ...input, active: true });
	});
	return { id };
}

/**
 * Renames a category or moves it to another group. Its expenses go with it:
 * moving to a group of another kind changes the Resumo of every month it has
 * expenses in (the screen warns).
 */
export async function updateExpenseCategory(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, ...changes } = updateExpenseCategoryInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const category = await findCategory(tx, clinicId, id);
		if (changes.groupId !== category.groupId) {
			await assertActiveGroup(tx, clinicId, changes.groupId);
		}
		await tx.chartOfAccounts.updateCategory(clinicId, id, changes);
	});
}

/** An inactive category leaves the pickers; its expenses keep it. */
export async function setExpenseCategoryActive(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, active } = setExpenseCategoryActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		await findCategory(tx, clinicId, id);
		await tx.chartOfAccounts.updateCategory(clinicId, id, { active });
	});
}
