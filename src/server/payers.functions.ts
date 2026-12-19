import { createServerFn } from "@tanstack/react-start";
import {
	type CreatePayerInput,
	createPayer,
	listPayers,
	type SetPayerActiveInput,
	setPayerActive,
	type UpdatePayerInput,
	updatePayer,
} from "../core/use-cases/payers.ts";
import { clinicOnly, clinicRequest, runAction } from "./action.ts";
import { repositories, requireClinicContext } from "./session.ts";

export const getPayers = createServerFn({ method: "GET" })
	.validator(clinicOnly)
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return listPayers(repositories(), context);
	});

export const addPayer = createServerFn({ method: "POST" })
	.validator(clinicRequest<CreatePayerInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => createPayer(repositories(), context, data.input));
	});

export const savePayer = createServerFn({ method: "POST" })
	.validator(clinicRequest<UpdatePayerInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => updatePayer(repositories(), context, data.input));
	});

export const togglePayer = createServerFn({ method: "POST" })
	.validator(clinicRequest<SetPayerActiveInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => setPayerActive(repositories(), context, data.input));
	});
