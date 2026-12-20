import { createServerFn } from "@tanstack/react-start";
import {
	type GetMonthlySummaryInput,
	type GetYearlyStatementInput,
	getMonthStatement,
	getYearlyStatement,
} from "../core/use-cases/summaries.ts";
import { clinicRequest, orNotFound } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getYearStatement = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<GetYearlyStatementInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return getYearlyStatement(repositories(), context, data.input);
	});

/** A month that is not a month ("2027-13", "abc") answers "not found". */
export const getMonthDetail = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<GetMonthlySummaryInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => getMonthStatement(repositories(), context, data.input));
	});
