import { createServerFn } from "@tanstack/react-start";
import {
	type ArchiveHealthFormInput,
	archiveHealthForm,
	type CompleteHealthFormInput,
	completeHealthForm,
	discardHealthForm,
	getHealthForm,
	getPatientHealth,
	type HealthFormInput,
	type PatientHealthInput,
	type SaveHealthFormInput,
	saveHealthForm,
	startHealthForm,
} from "../core/use-cases/health-forms.ts";
import { clinicRequest, orNotFound, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** The reads take only ids: nothing about the patient reaches an address. */
export const getHealthOf = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<PatientHealthInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => getPatientHealth(repositories(), context, data.input));
	});

export const getHealthFormRecord = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<HealthFormInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => getHealthForm(repositories(), context, data.input));
	});

export const addHealthForm = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<PatientHealthInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => startHealthForm(repositories(), context, data.input));
	});

export const saveHealthFormDraft = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SaveHealthFormInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => saveHealthForm(repositories(), context, data.input));
	});

export const finishHealthForm = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CompleteHealthFormInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => completeHealthForm(repositories(), context, data.input));
	});

export const dropHealthForm = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<HealthFormInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => discardHealthForm(repositories(), context, data.input));
	});

export const markHealthFormArchived = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<ArchiveHealthFormInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => archiveHealthForm(repositories(), context, data.input));
	});
