import { createServerFn } from "@tanstack/react-start";
import {
	type CreatePayerInput,
	createPayer,
	type SetPayerActiveInput,
	setPayerActive,
	type UpdatePayerInput,
	updatePayer,
} from "../core/use-cases/payers.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const addPayer = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreatePayerInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createPayer(repositories(), context, data.input));
	});

export const savePayer = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdatePayerInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updatePayer(repositories(), context, data.input));
	});

export const togglePayer = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetPayerActiveInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setPayerActive(repositories(), context, data.input));
	});
