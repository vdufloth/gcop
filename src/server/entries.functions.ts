import { createServerFn } from "@tanstack/react-start";
import {
	type CreateEntryInput,
	createEntry,
	deleteEntry,
	type EntryIdInput,
	getEntry,
	type ListEntriesInput,
	type ListEntriesOfInput,
	type ListOpenEntriesInput,
	type ListPayerEntriesInput,
	listEntries,
	listEntriesOf,
	listOpenEntries,
	listPayerEntries,
	type UpdateEntryInput,
	updateEntry,
} from "../core/use-cases/entries.ts";
import { clinicRequest, orNotFound, runAction } from "./action.ts";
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
		return orNotFound(() => listEntriesOf(repositories(), context, data.input));
	});

/** The latest entries of every payer (Contratos). */
export const getPayerEntries = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListPayerEntriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listPayerEntries(repositories(), context, data.input);
	});

/**
 * Entries of any month with a balance to receive. POST although it only
 * reads: the search carries part of a patient's name, which must not end up
 * in addresses and access logs.
 */
export const findOpenEntries = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<ListOpenEntriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listOpenEntries(repositories(), context, data.input);
	});

export const getEntryDetail = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<EntryIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => getEntry(repositories(), context, data.input));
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
