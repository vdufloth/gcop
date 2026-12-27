import { createServerFn } from "@tanstack/react-start";
import {
	type AppointmentIdInput,
	type CreateAppointmentInput,
	createAppointment,
	deleteAppointment,
	getAppointment,
	type ListAppointmentsInput,
	type ListAppointmentsOfInput,
	type ListOpenAppointmentsInput,
	listAppointments,
	listAppointmentsOf,
	listOpenAppointments,
	type UpdateAppointmentInput,
	updateAppointment,
} from "../core/use-cases/appointments.ts";
import { clinicRequest, orNotFound, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

export const getAppointments = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListAppointmentsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listAppointments(repositories(), context, data.input);
	});

/** The appointments of one patient. */
export const getAppointmentsOf = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<ListAppointmentsOfInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => listAppointmentsOf(repositories(), context, data.input));
	});

/**
 * Appointments of any month with a balance to receive. POST although it only
 * reads: the search carries part of a patient's name, which must not end up
 * in addresses and access logs.
 */
export const findOpenAppointments = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<ListOpenAppointmentsInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return listOpenAppointments(repositories(), context, data.input);
	});

export const getAppointmentDetail = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<AppointmentIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => getAppointment(repositories(), context, data.input));
	});

export const addAppointment = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<CreateAppointmentInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => createAppointment(repositories(), context, data.input));
	});

export const saveAppointment = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateAppointmentInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateAppointment(repositories(), context, data.input));
	});

export const removeAppointment = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<AppointmentIdInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteAppointment(repositories(), context, data.input));
	});
