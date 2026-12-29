import { createServerFn } from "@tanstack/react-start";
import {
	type GetPartnerReportInput,
	getPartnerReport,
	type ListPartnerTransfersInput,
	listPartnerTransfers,
} from "../core/use-cases/partner-reports.ts";
import {
	type RegisterTransferPaymentInput,
	registerTransferPayment,
	type UndoTransferPaymentInput,
	type UpdateTransferPaymentInput,
	undoTransferPayment,
	updateTransferPayment,
} from "../core/use-cases/transfer-payments.ts";
import { clinicRequest, orNotFound, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** One partner's report of a month; an unknown partner answers "not found". */
export const getPartnerStatement = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<GetPartnerReportInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => getPartnerReport(repositories(), context, data.input));
	});

export const getPartnerTransfers = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListPartnerTransfersInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listPartnerTransfers(repositories(), context, data.input);
	});

export const addTransferPayment = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<RegisterTransferPaymentInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() =>
			registerTransferPayment(repositories(), context, data.input),
		);
	});

export const saveTransferPayment = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateTransferPaymentInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateTransferPayment(repositories(), context, data.input));
	});

export const removeTransferPayment = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UndoTransferPaymentInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => undoTransferPayment(repositories(), context, data.input));
	});
