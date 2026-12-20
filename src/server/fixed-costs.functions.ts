import { createServerFn } from "@tanstack/react-start";
import {
	type CreateFixedCostInput,
	createFixedCost,
	type DeleteFixedCostInput,
	deleteFixedCost,
	type EndFixedCostInput,
	endFixedCost,
	type ListFixedCostsInput,
	listFixedCosts,
	type SetFixedCostMonthInput,
	setFixedCostMonth,
	type UpdateFixedCostInput,
	updateFixedCost,
} from "../core/use-cases/fixed-costs.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getFixedCosts = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListFixedCostsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listFixedCosts(repositories(), context, data.input);
	});

export const addFixedCost = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateFixedCostInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createFixedCost(repositories(), context, data.input));
	});

export const saveFixedCost = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateFixedCostInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateFixedCost(repositories(), context, data.input));
	});

export const saveFixedCostMonth = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetFixedCostMonthInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setFixedCostMonth(repositories(), context, data.input));
	});

export const finishFixedCost = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<EndFixedCostInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => endFixedCost(repositories(), context, data.input));
	});

export const removeFixedCost = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<DeleteFixedCostInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteFixedCost(repositories(), context, data.input));
	});
