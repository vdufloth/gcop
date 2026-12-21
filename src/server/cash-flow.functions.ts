import { createServerFn } from "@tanstack/react-start";
import { type GetCashFlowInput, getCashFlow } from "../core/use-cases/cash-flow.ts";
import { clinicRequest } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getCashFlowYear = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<GetCashFlowInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return getCashFlow(repositories(), context, data.input);
	});
