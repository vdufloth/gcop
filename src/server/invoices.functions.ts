import { createServerFn } from "@tanstack/react-start";
import {
	type CreateInvoiceInput,
	createInvoice,
	deleteInvoice,
	type InvoiceIdInput,
	type ListInvoicesInput,
	type ListInvoicesOfInput,
	type ListPendingInvoicesInput,
	listInvoices,
	listInvoicesOf,
	listPendingInvoices,
	type UpdateInvoiceInput,
	updateInvoice,
} from "../core/use-cases/invoices.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** The invoices issued in a month. */
export const getInvoices = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListInvoicesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listInvoices(repositories(), context, data.input);
	});

/** The invoices of one appointment or other revenue. */
export const getInvoicesOf = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListInvoicesOfInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listInvoicesOf(repositories(), context, data.input);
	});

/** What still has to be invoiced, of any month. */
export const getPendingInvoices = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListPendingInvoicesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listPendingInvoices(repositories(), context, data.input);
	});

export const addInvoice = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateInvoiceInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createInvoice(repositories(), context, data.input));
	});

export const saveInvoice = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateInvoiceInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateInvoice(repositories(), context, data.input));
	});

export const removeInvoice = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<InvoiceIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteInvoice(repositories(), context, data.input));
	});
