import { createServerFn } from "@tanstack/react-start";
import { listPaymentMethods } from "../core/use-cases/payment-methods.ts";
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
import { clinicOnly, clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getReceipts = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListReceiptsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listReceipts(repositories(), context, data.input);
	});

/** What the receipt form offers: active payment methods and today's date. */
export const getReceiptOptions = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		const paymentMethods = await listPaymentMethods(repositories(), context, {
			activeOnly: true,
		});
		return { today: context.today, paymentMethods };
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
