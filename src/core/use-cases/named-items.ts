import { z } from "zod";
import { newId } from "../domain/id.ts";
import type { NamedItem, NamedItemRepository, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	type ListFilter,
	listFilter,
	recordId,
	recordName,
} from "./shared.ts";

/*
 * Use cases of the short name lists of a clinic. Procedures and payment
 * methods are the same thing with different words (a procedure also has a usual
 * price), so both are built here: `procedures.ts` and `payment-methods.ts` only
 * describe their list.
 */

export const createNamedItemInput = z.object({ name: recordName });
export const renameNamedItemInput = z.object({ id: recordId, name: recordName });
export const setNamedItemActiveInput = z.object({ id: recordId, active: activeFlag });

export type CreateNamedItemInput = z.input<typeof createNamedItemInput>;
export type RenameNamedItemInput = z.input<typeof renameNamedItemInput>;
export type SetNamedItemActiveInput = z.input<typeof setNamedItemActiveInput>;

/** What the user fills in of an item. */
type Filled<Item extends NamedItem> = Omit<Item, "id" | "active">;

export interface NamedItemList<Item extends NamedItem> {
	/** Which repository holds the list. */
	repository: (repos: Repositories) => NamedItemRepository<Item>;
	/** What the user reads when the item is not of the clinic. */
	notFoundMessage: string;
	createInput: z.ZodType<Filled<Item>>;
	/** What is left out of an edit stays as it was. */
	updateInput: z.ZodType<Partial<Filled<Item>> & { id: string }>;
}

async function assertExists<Item extends NamedItem>(
	list: NamedItemList<Item>,
	repos: Repositories,
	clinicId: string,
	itemId: string,
): Promise<void> {
	const item = await list.repository(repos).findById(clinicId, itemId);
	if (!item) throw new DomainError("not_found", list.notFoundMessage);
}

/**
 * The four use cases of a name list.
 *
 * Example: `namedItemUseCases({ repository: (repos) => repos.paymentMethods,
 * notFoundMessage: "Forma de pagamento não encontrada.", createInput: createNamedItemInput,
 * updateInput: renameNamedItemInput }).create(repos, context, { name })`.
 */
export function namedItemUseCases<Item extends NamedItem>(list: NamedItemList<Item>) {
	return {
		/** By name. */
		async list(
			repos: Repositories,
			context: ClinicContext,
			rawFilter?: ListFilter,
		): Promise<Item[]> {
			const { activeOnly } = listFilter.parse(rawFilter);
			const items = await list.repository(repos).list(context.clinic.id);
			return activeOnly ? items.filter((item) => item.active) : items;
		},

		/** A name already in use is refused. */
		async create(
			repos: Repositories,
			context: ClinicContext,
			rawInput: unknown,
		): Promise<{ id: string }> {
			const filled = list.createInput.parse(rawInput);
			const id = newId();
			// `Item` is what was filled in plus these two: TypeScript cannot see it.
			const item = { ...filled, id, active: true } as unknown as Item;
			await list.repository(repos).insert(context.clinic.id, item);
			return { id };
		},

		async update(
			repos: Repositories,
			context: ClinicContext,
			rawInput: unknown,
		): Promise<void> {
			const { id, ...changes } = list.updateInput.parse(rawInput);
			const clinicId = context.clinic.id;
			await repos.transaction(async (tx) => {
				await assertExists(list, tx, clinicId, id);
				await list
					.repository(tx)
					.update(clinicId, id, changes as Partial<Omit<Item, "id">>);
			});
		},

		/** Inactive items leave the pickers but stay on the records that use them. */
		async setActive(
			repos: Repositories,
			context: ClinicContext,
			rawInput: unknown,
		): Promise<void> {
			const { id, active } = setNamedItemActiveInput.parse(rawInput);
			const clinicId = context.clinic.id;
			await repos.transaction(async (tx) => {
				await assertExists(list, tx, clinicId, id);
				await list
					.repository(tx)
					.update(clinicId, id, { active } as Partial<Omit<Item, "id">>);
			});
		},
	};
}
