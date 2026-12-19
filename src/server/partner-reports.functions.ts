import { createServerFn } from "@tanstack/react-start";
import {
	type GetPartnerReportInput,
	getPartnerReport,
	type ListPartnerTransfersInput,
	listPartnerTransfers,
} from "../core/use-cases/partner-reports.ts";
import { clinicRequest, orNotFound } from "./action.ts";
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
