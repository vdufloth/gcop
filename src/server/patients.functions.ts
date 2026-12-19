import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { DomainError } from "../core/use-cases/context.ts";
import {
	type CreatePatientInput,
	createPatient,
	getPatient,
	type SearchPatientsInput,
	searchPatients,
	type UpdatePatientInput,
	updatePatient,
} from "../core/use-cases/patients.ts";
import { clinicRequest, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const findPatients = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<SearchPatientsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return searchPatients(repositories(), context, data.input);
	});

export const getPatientRecord = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<{ id: string }>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		try {
			return await getPatient(repositories(), context, data.input);
		} catch (error) {
			if (error instanceof DomainError && error.code === "not_found") throw notFound();
			throw error;
		}
	});

export const addPatient = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreatePatientInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createPatient(repositories(), context, data.input));
	});

export const savePatient = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdatePatientInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updatePatient(repositories(), context, data.input));
	});
