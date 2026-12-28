import { createServerFn } from "@tanstack/react-start";
import {
	type CreateFollowUpInput,
	createFollowUp,
	type DoneFollowUpsInput,
	deleteFollowUp,
	type FollowUpIdInput,
	listDoneFollowUps,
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

/**
 * A page of the closed follow-ups. POST, so the name being searched travels in
 * the body and never in an address.
 */
export const findDoneFollowUps = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<DoneFollowUpsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listDoneFollowUps(repositories(), context, data.input);
	});

export const getPatientFollowUps = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<PatientFollowUpsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => listPatientFollowUps(repositories(), context, data.input));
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
