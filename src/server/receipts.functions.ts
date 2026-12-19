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
import { repositories, requireClinicContext } from "./session.ts";

export const getReceipts = createServerFn({ method: "GET" })
	.validator(clinicRequest<ListReceiptsInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return listReceipts(repositories(), context, data.input);
	});

/** What the receipt form offers: active payment methods and today's date. */
export const getReceiptOptions = createServerFn({ method: "GET" })
	.validator(clinicOnly)
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		const paymentMethods = await listPaymentMethods(repositories(), context, {
			activeOnly: true,
		});
		return { today: context.today, paymentMethods };
	});

export const addReceipt = createServerFn({ method: "POST" })
	.validator(clinicRequest<RegisterReceiptInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => registerReceipt(repositories(), context, data.input));
	});

export const saveReceipt = createServerFn({ method: "POST" })
	.validator(clinicRequest<UpdateReceiptInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => updateReceipt(repositories(), context, data.input));
	});

export const removeReceipt = createServerFn({ method: "POST" })
	.validator(clinicRequest<DeleteReceiptInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => deleteReceipt(repositories(), context, data.input));
	});
