import { and, asc, eq } from "drizzle-orm";
import { searchKey } from "../../../core/domain/text.ts";
import type { ChartOfAccountsRepository } from "../../../core/ports/chart-of-accounts.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import { expenseCategories, expenseGroups } from "../schema.ts";
import { withNameKey } from "./named-item.ts";

const DUPLICATE_GROUP = "Já existe um grupo com esse nome.";
const DUPLICATE_CATEGORY = "Já existe uma categoria com esse nome.";

const groupColumns = {
	id: expenseGroups.id,
	name: expenseGroups.name,
	kind: expenseGroups.kind,
	sortOrder: expenseGroups.sortOrder,
	active: expenseGroups.active,
};

const categoryColumns = {
	id: expenseCategories.id,
	groupId: expenseCategories.groupId,
	name: expenseCategories.name,
	active: expenseCategories.active,
};

function groupById(clinicId: string, groupId: string) {
	return and(eq(expenseGroups.clinicId, clinicId), eq(expenseGroups.id, groupId));
}

function categoryById(clinicId: string, categoryId: string) {
	return and(
		eq(expenseCategories.clinicId, clinicId),
		eq(expenseCategories.id, categoryId),
	);
}

export function createChartOfAccountsRepository(db: Db): ChartOfAccountsRepository {
	return {
		async listGroups(clinicId) {
			return db
				.select(groupColumns)
				.from(expenseGroups)
				.where(eq(expenseGroups.clinicId, clinicId))
				.orderBy(asc(expenseGroups.sortOrder), asc(expenseGroups.nameKey));
		},
		async listCategories(clinicId) {
			return db
				.select(categoryColumns)
				.from(expenseCategories)
				.where(eq(expenseCategories.clinicId, clinicId))
				.orderBy(asc(expenseCategories.nameKey));
		},
		async findGroup(clinicId, groupId) {
			const [row] = await db
				.select(groupColumns)
				.from(expenseGroups)
				.where(groupById(clinicId, groupId));
			return row ?? null;
		},
		async findCategory(clinicId, categoryId) {
			const [row] = await db
				.select(categoryColumns)
				.from(expenseCategories)
				.where(categoryById(clinicId, categoryId));
			return row ?? null;
		},
		async insertGroup(clinicId, group) {
			const row = { ...group, clinicId, nameKey: searchKey(group.name) };
			await rejecting(
				"unique",
				DUPLICATE_GROUP,
				() => db.insert(expenseGroups).values(row),
				"name",
			);
		},
		async updateGroup(clinicId, groupId, changes) {
			await rejecting(
				"unique",
				DUPLICATE_GROUP,
				() =>
					db
						.update(expenseGroups)
						.set(withNameKey(changes))
						.where(groupById(clinicId, groupId)),
				"name",
			);
		},
		async insertCategory(clinicId, category) {
			const row = { ...category, clinicId, nameKey: searchKey(category.name) };
			await rejecting(
				"unique",
				DUPLICATE_CATEGORY,
				() => db.insert(expenseCategories).values(row),
				"name",
			);
		},
		async updateCategory(clinicId, categoryId, changes) {
			await rejecting(
				"unique",
				DUPLICATE_CATEGORY,
				() =>
					db
						.update(expenseCategories)
						.set(withNameKey(changes))
						.where(categoryById(clinicId, categoryId)),
				"name",
			);
		},
	};
}
