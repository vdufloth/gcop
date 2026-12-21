import { createServerFn } from "@tanstack/react-start";
import {
	type CreatePatientInput,
	createPatient,
	type DeletePatientInput,
	deletePatient,
	getPatient,
	type SearchPatientChoicesInput,
	type SearchPatientsInput,
	type SetPatientActiveInput,
	searchPatientChoices,
	searchPatients,
	setPatientActive,
	type UpdatePatientInput,
	updatePatient,
} from "../core/use-cases/patients.ts";
import { clinicRequest, orNotFound, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/**
 * POST although it only reads: the search is part of a patient's name, which
 * must not end up in addresses and access logs.
 */
export const findPatients = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SearchPatientsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return searchPatients(repositories(), context, data.input);
	});

/** The patient picker's choices; POST for the same reason as `findPatients`. */
export const findPatientChoices = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SearchPatientChoicesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return searchPatientChoices(repositories(), context, data.input);
	});

export const getPatientRecord = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<{ id: string }>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => getPatient(repositories(), context, data.input));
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

export const togglePatient = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetPatientActiveInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setPatientActive(repositories(), context, data.input));
	});

export const removePatient = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<DeletePatientInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deletePatient(repositories(), context, data.input));
	});
