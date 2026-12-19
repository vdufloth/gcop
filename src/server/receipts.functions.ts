import { createServerFn } from "@tanstack/react-start";
import {
	type DeleteReceiptInput,
	deleteReceipt,
	type ListReceiptsInput,
	listReceipts,
	type RegisterReceiptInput,
	registerReceipt,
	type UpdateReceiptInput,
	updateReceipt,
} from "../core/use-cases/receipts.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getReceipts = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListReceiptsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listReceipts(repositories(), context, data.input);
	});

export const addReceipt = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<RegisterReceiptInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => registerReceipt(repositories(), context, data.input));
	});

export const saveReceipt = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateReceiptInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateReceipt(repositories(), context, data.input));
	});

export const removeReceipt = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<DeleteReceiptInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteReceipt(repositories(), context, data.input));
	});
