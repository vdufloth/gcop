import { createServerFn } from "@tanstack/react-start";
import {
	type AddNoteInput,
	type AppointmentNoteInput,
	addNote,
	type DeleteNoteInput,
	deleteNote,
	getAppointmentClinicalRecord,
	listPatientNotes,
	type PatientNotesInput,
	type UpdateNoteInput,
	updateNote,
} from "../core/use-cases/clinical-notes.ts";
import { clinicRequest, orNotFound, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** The reads take only ids: nothing about the patient reaches an address. */
export const getNotesOf = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<PatientNotesInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => listPatientNotes(repositories(), context, data.input));
	});

export const getClinicalSideOf = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<AppointmentNoteInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() =>
			getAppointmentClinicalRecord(repositories(), context, data.input),
		);
	});

export const writeNote = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<AddNoteInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => addNote(repositories(), context, data.input));
	});

export const saveNote = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UpdateNoteInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => updateNote(repositories(), context, data.input));
	});

export const removeNote = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<DeleteNoteInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => deleteNote(repositories(), context, data.input));
	});
