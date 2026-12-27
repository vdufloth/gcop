import { createServerFn } from "@tanstack/react-start";
import {
	type CreateOtherRevenueInput,
	createOtherRevenue,
	type DeleteOtherRevenueInput,
	deleteOtherRevenue,
	listExpectedRevenue,
	type OtherRevenueVersionInput,
	type ReceiveOtherRevenueInput,
	receiveOtherRevenue,
	type UpdateOtherRevenueInput,
	undoOtherRevenue,
	updateOtherRevenue,
} from "../core/use-cases/other-revenues.ts";
import { clinicOnly, clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** What payers still have to pay, of any month. */
export const getExpectedRevenue = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return listExpectedRevenue(repositories(), context);
	});

export const addOtherRevenue = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateOtherRevenueInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createOtherRevenue(repositories(), context, data.input));
	});

export const saveOtherRevenue = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateOtherRevenueInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateOtherRevenue(repositories(), context, data.input));
	});

export const markOtherRevenueReceived = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<ReceiveOtherRevenueInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => receiveOtherRevenue(repositories(), context, data.input));
	});

export const markOtherRevenueExpected = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<OtherRevenueVersionInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => undoOtherRevenue(repositories(), context, data.input));
	});

export const removeOtherRevenue = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<DeleteOtherRevenueInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteOtherRevenue(repositories(), context, data.input));
	});
