import { createServerFn } from "@tanstack/react-start";
import {
	type CreateFollowUpInput,
	countOverdueFollowUps,
	createFollowUp,
	deleteFollowUp,
	type EntryFollowUpsInput,
	type FollowUpIdInput,
	followUpAlerts,
	listEntryFollowUps,
	listFollowUps,
	listPatientFollowUps,
	type PatientFollowUpsInput,
	type UpdateFollowUpInput,
	updateFollowUp,
} from "../core/use-cases/follow-ups.ts";
import { clinicOnly, clinicRequest, orNotFound, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** The follow-up screen: every tab and its count. */
export const getFollowUps = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return listFollowUps(repositories(), context);
	});

/** Overdue and upcoming follow-ups for the home screen. */
export const getFollowUpAlerts = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return followUpAlerts(repositories(), context);
	});

/** The number on the menu's "Retornos" badge. */
export const getOverdueFollowUpCount = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicOnly)
	.handler(async ({ context: { clinicContext: context } }) => {
		return countOverdueFollowUps(repositories(), context);
	});

export const getPatientFollowUps = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<PatientFollowUpsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => listPatientFollowUps(repositories(), context, data.input));
	});

export const getEntryFollowUps = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<EntryFollowUpsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => listEntryFollowUps(repositories(), context, data.input));
	});

export const addFollowUp = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateFollowUpInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createFollowUp(repositories(), context, data.input));
	});

export const saveFollowUp = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateFollowUpInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateFollowUp(repositories(), context, data.input));
	});

export const removeFollowUp = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<FollowUpIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteFollowUp(repositories(), context, data.input));
	});
