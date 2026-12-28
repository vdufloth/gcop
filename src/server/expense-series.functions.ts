import { createServerFn } from "@tanstack/react-start";
import {
	type CreateExpenseSeriesInput,
	createExpenseSeries,
	type EndExpenseSeriesInput,
	type ExtendExpenseSeriesInput,
	endExpenseSeries,
	extendExpenseSeries,
	listOpenExpensesOfSeries,
	type SeriesIdInput,
	type UpdateExpenseSeriesInput,
	updateExpenseSeries,
} from "../core/use-cases/expense-series.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const addExpenseSeries = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateExpenseSeriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createExpenseSeries(repositories(), context, data.input));
	});

export const saveExpenseSeries = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateExpenseSeriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateExpenseSeries(repositories(), context, data.input));
	});

export const finishExpenseSeries = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<EndExpenseSeriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => endExpenseSeries(repositories(), context, data.input));
	});

/** What is still to pay of a recurring expense, to say what ending it deletes. */
export const getOpenExpensesOfSeries = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<SeriesIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listOpenExpensesOfSeries(repositories(), context, data.input);
	});

export const extendExpenses = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<ExtendExpenseSeriesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => extendExpenseSeries(repositories(), context, data.input));
	});
