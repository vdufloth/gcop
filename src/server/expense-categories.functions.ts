import { createServerFn } from "@tanstack/react-start";
import {
	type CreateExpenseCategoryInput,
	type CreateExpenseGroupInput,
	createExpenseCategory,
	createExpenseGroup,
	type SetExpenseCategoryActiveInput,
	type SetExpenseGroupActiveInput,
	setExpenseCategoryActive,
	setExpenseGroupActive,
	type UpdateExpenseCategoryInput,
	type UpdateExpenseGroupInput,
	updateExpenseCategory,
	updateExpenseGroup,
} from "../core/use-cases/expense-categories.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const addExpenseGroup = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateExpenseGroupInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createExpenseGroup(repositories(), context, data.input));
	});

export const saveExpenseGroup = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateExpenseGroupInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateExpenseGroup(repositories(), context, data.input));
	});

export const toggleExpenseGroup = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetExpenseGroupActiveInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setExpenseGroupActive(repositories(), context, data.input));
	});

export const addExpenseCategory = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateExpenseCategoryInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createExpenseCategory(repositories(), context, data.input));
	});

export const saveExpenseCategory = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateExpenseCategoryInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateExpenseCategory(repositories(), context, data.input));
	});

export const toggleExpenseCategory = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetExpenseCategoryActiveInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() =>
			setExpenseCategoryActive(repositories(), context, data.input),
		);
	});
