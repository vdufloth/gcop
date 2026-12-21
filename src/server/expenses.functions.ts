import { createServerFn } from "@tanstack/react-start";
import {
	type CreateExpenseInput,
	createExpense,
	type DeleteExpenseInput,
	deleteExpense,
	type ListExpensesInput,
	listExpenses,
	type PayExpenseInput,
	payExpense,
	type UnpayExpenseInput,
	type UpdateExpenseInput,
	unpayExpense,
	updateExpense,
} from "../core/use-cases/expenses.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getExpenses = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListExpensesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listExpenses(repositories(), context, data.input);
	});

export const addExpense = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateExpenseInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createExpense(repositories(), context, data.input));
	});

export const saveExpense = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateExpenseInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateExpense(repositories(), context, data.input));
	});

export const markExpensePaid = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<PayExpenseInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => payExpense(repositories(), context, data.input));
	});

export const markExpenseUnpaid = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UnpayExpenseInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => unpayExpense(repositories(), context, data.input));
	});

export const removeExpense = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<DeleteExpenseInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteExpense(repositories(), context, data.input));
	});
