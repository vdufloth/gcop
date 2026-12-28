import { and, asc, eq } from "drizzle-orm";
import { searchKey } from "../../../core/domain/text.ts";
import type { NamedItem, NamedItemRepository } from "../../../core/ports/named-item.ts";
import type { Db } from "../client.ts";
import { rejecting } from "../errors.ts";
import type { paymentMethods, procedures } from "../schema.ts";

/** The tables with the named-item columns. */
type NamedItemTable = typeof procedures | typeof paymentMethods;
type Column = NamedItemTable["id" | "name" | "active"];

/**
 * Repository of a short list of names (procedures, payment methods), always by
 * name. `duplicateMessage` is what the user reads when the name is already
 * taken; `ownColumns` are the columns of `Item` that the other lists do not have.
 *
 * Example: `createNamedItemRepository(db, paymentMethods, "Já existe uma forma de
 * pagamento com esse nome.", {})`.
 */
export function createNamedItemRepository<Item extends NamedItem = NamedItem>(
	db: Db,
	itemTable: NamedItemTable,
	duplicateMessage: string,
	ownColumns: Record<Exclude<keyof Item, keyof NamedItem>, unknown>,
): NamedItemRepository<Item> {
	// The tables share these columns, so the queries are written once against one
	// of them; the query builder cannot type a union of tables.
	const table = itemTable as typeof procedures;
	const columns = {
		id: table.id,
		name: table.name,
		active: table.active,
		...(ownColumns as Record<string, Column>),
	};
	const byId = (clinicId: string, itemId: string) =>
		and(eq(table.clinicId, clinicId), eq(table.id, itemId));

	return {
		async list(clinicId) {
			const rows = await db
				.select(columns)
				.from(table)
				.where(eq(table.clinicId, clinicId))
				.orderBy(asc(table.nameKey));
			return rows as unknown as Item[];
		},
		async findById(clinicId, itemId) {
			const [row] = await db.select(columns).from(table).where(byId(clinicId, itemId));
			return (row as unknown as Item | undefined) ?? null;
		},
		async insert(clinicId, item) {
			const row = {
				...item,
				clinicId,
				nameKey: searchKey(item.name),
				// No longer read (the lists are by name); the column stays, NOT NULL.
				sortOrder: 0,
			};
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
