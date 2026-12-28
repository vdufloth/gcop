import { and, asc, eq } from "drizzle-orm";
import { searchKey } from "../../../core/domain/text.ts";
import type { NamedItemRepository } from "../../../core/ports/named-item.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import type { paymentMethods, procedures } from "../schema.ts";

/** The tables with the named-item columns; they differ only in their name. */
type NamedItemTable = typeof procedures | typeof paymentMethods;

/**
 * Repository of a short, ordered list of names (procedures, payment methods).
 * `duplicateMessage` is what the user reads when the name is already taken.
 *
 * Example: `createNamedItemRepository(db, procedures, "Já existe um procedimento com esse nome.")`.
 */
export function createNamedItemRepository(
	db: Db,
	itemTable: NamedItemTable,
	duplicateMessage: string,
): NamedItemRepository {
	// The two tables have the same columns, so the queries are written once
	// against one of them; the query builder cannot type a union of tables.
	const table = itemTable as typeof procedures;
	const columns = {
		id: table.id,
		name: table.name,
		sortOrder: table.sortOrder,
		active: table.active,
	};
	const byId = (clinicId: string, itemId: string) =>
		and(eq(table.clinicId, clinicId), eq(table.id, itemId));

	return {
		async list(clinicId) {
			return db
				.select(columns)
				.from(table)
				.where(eq(table.clinicId, clinicId))
				.orderBy(asc(table.sortOrder), asc(table.nameKey));
		},
		async findById(clinicId, itemId) {
			const [row] = await db.select(columns).from(table).where(byId(clinicId, itemId));
			return row ?? null;
		},
		async insert(clinicId, item) {
			const row = { ...item, clinicId, nameKey: searchKey(item.name) };
			await rejecting(
				"unique",
				duplicateMessage,
				() => db.insert(table).values(row),
				"name",
			);
		},
		async update(clinicId, itemId, changes) {
			await rejecting(
				"unique",
				duplicateMessage,
				() => db.update(table).set(withNameKey(changes)).where(byId(clinicId, itemId)),
				"name",
			);
		},
	};
}

/** Keeps `name_key` in step with the name whenever the name changes. */
export function withNameKey<T extends { name?: string }>(
	changes: T,
): T & { nameKey?: string } {
	if (changes.name === undefined) return changes;
	return { ...changes, nameKey: searchKey(changes.name) };
}
