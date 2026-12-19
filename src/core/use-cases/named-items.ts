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
 * Use cases of the short, ordered name lists of a clinic. Procedures and
 * payment methods are the same thing with different words, so both are built
 * here: `procedures.ts` and `payment-methods.ts` only name their list.
 */

export const createNamedItemInput = z.object({ name: recordName });
export const renameNamedItemInput = z.object({ id: recordId, name: recordName });
export const setNamedItemActiveInput = z.object({ id: recordId, active: activeFlag });

export type CreateNamedItemInput = z.input<typeof createNamedItemInput>;
export type RenameNamedItemInput = z.input<typeof renameNamedItemInput>;
export type SetNamedItemActiveInput = z.input<typeof setNamedItemActiveInput>;

export interface NamedItemList {
	/** Which repository holds the list. */
	repository: (repos: Repositories) => NamedItemRepository;
	/** What the user reads when the item is not of the clinic. */
	notFoundMessage: string;
}

async function existingItem(
	list: NamedItemList,
	repos: Repositories,
	clinicId: string,
	itemId: string,
): Promise<NamedItem> {
	const item = await list.repository(repos).findById(clinicId, itemId);
	if (!item) throw new DomainError("not_found", list.notFoundMessage);
	return item;
}

/**
 * The four use cases of a name list.
 *
 * Example: `namedItemUseCases({ repository: (repos) => repos.procedures,
 * notFoundMessage: "Procedimento não encontrado." }).create(repos, context, { name })`.
 */
export function namedItemUseCases(list: NamedItemList) {
	return {
		async list(
			repos: Repositories,
			context: ClinicContext,
			rawFilter?: ListFilter,
		): Promise<NamedItem[]> {
			const { activeOnly } = listFilter.parse(rawFilter);
			const items = await list.repository(repos).list(context.clinic.id);
			return activeOnly ? items.filter((item) => item.active) : items;
		},

		/** New items go to the end of the list. A name already in use is refused. */
		async create(
			repos: Repositories,
			context: ClinicContext,
			rawInput: unknown,
		): Promise<{ id: string }> {
			const { name } = createNamedItemInput.parse(rawInput);
			const clinicId = context.clinic.id;
			return repos.transaction(async (tx) => {
				const existing = await list.repository(tx).list(clinicId);
				const sortOrder = Math.max(0, ...existing.map((item) => item.sortOrder)) + 1;
				const id = newId();
				await list
					.repository(tx)
					.insert(clinicId, { id, name, sortOrder, active: true });
				return { id };
			});
		},

		async rename(
			repos: Repositories,
			context: ClinicContext,
			rawInput: unknown,
		): Promise<void> {
			const { id, name } = renameNamedItemInput.parse(rawInput);
			const clinicId = context.clinic.id;
			await repos.transaction(async (tx) => {
				await existingItem(list, tx, clinicId, id);
				await list.repository(tx).update(clinicId, id, { name });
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
				await existingItem(list, tx, clinicId, id);
				await list.repository(tx).update(clinicId, id, { active });
			});
		},
	};
}
