/**
 * Appointment use cases, in one place for whoever imports them: what is valid is in
 * `appointment-inputs.ts`, reading in `appointment-queries.ts`, writing in
 * `appointment-commands.ts`.
 */
export {
	createAppointment,
	deleteAppointment,
	updateAppointment,
} from "./appointment-commands.ts";
export type {
	AppointmentIdInput,
	CreateAppointmentInput,
	ListAppointmentsInput,
	ListAppointmentsOfInput,
	ListOpenAppointmentsInput,
	UpdateAppointmentInput,
} from "./appointment-inputs.ts";
export {
	OPEN_APPOINTMENTS_LIMIT,
	OPEN_APPOINTMENTS_MAX,
} from "./appointment-inputs.ts";
export type {
	AppointmentDetail,
	AppointmentMonth,
	AppointmentTotals,
	AppointmentView,
	OpenAppointments,
} from "./appointment-queries.ts";
export {
	getAppointment,
	listAppointments,
	listAppointmentsOf,
	listOpenAppointments,
} from "./appointment-queries.ts";
