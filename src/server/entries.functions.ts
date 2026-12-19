import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { DomainError } from "../core/use-cases/context.ts";
import {
	type CreateEntryInput,
	createEntry,
	deleteEntry,
	type EntryIdInput,
	getEntry,
	type ListEntriesInput,
	type ListEntriesOfInput,
	type ListOpenEntriesInput,
	listEntries,
	listEntriesOf,
	listOpenEntries,
	type UpdateEntryInput,
	updateEntry,
} from "../core/use-cases/entries.ts";
import { listPartners } from "../core/use-cases/partners.ts";
import { listPayers } from "../core/use-cases/payers.ts";
import { listProcedures } from "../core/use-cases/procedures.ts";
import { clinicOnly, clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getEntries = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListEntriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listEntries(repositories(), context, data.input);
	});

/** The entries of one patient or of one payer. */
export const getEntriesOf = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListEntriesOfInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listEntriesOf(repositories(), context, data.input);
	});

/** Entries of any month with a balance to receive. */
export const findOpenEntries = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListOpenEntriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listOpenEntries(repositories(), context, data.input);
	});

export const getEntryDetail = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<EntryIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		try {
			return await getEntry(repositories(), context, data.input);
		} catch (error) {
			if (error instanceof DomainError && error.code === "not_found") throw notFound();
			throw error;
		}
	});

/**
 * What the entry form and the list filters offer, with today's terms. Inactive
 * records come too (flagged): filters list them, pickers leave them out.
 */
export const getEntryOptions = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		const repos = repositories();
		const [partners, procedures, payers] = await Promise.all([
			listPartners(repos, context),
			listProcedures(repos, context),
			listPayers(repos, context),
		]);
		return {
			today: context.today,
			taxRateBps: context.clinic.taxRateBps,
			partners,
			procedures,
			payers,
		};
	});

export const addEntry = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateEntryInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createEntry(repositories(), context, data.input));
	});

export const saveEntry = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateEntryInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateEntry(repositories(), context, data.input));
	});

export const removeEntry = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<EntryIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteEntry(repositories(), context, data.input));
	});
