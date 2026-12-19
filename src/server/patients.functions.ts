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
import { repositories, requireClinicContext } from "./session.ts";

export const findPatients = createServerFn({ method: "GET" })
	.validator(clinicRequest<SearchPatientsInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return searchPatients(repositories(), context, data.input);
	});

export const getPatientRecord = createServerFn({ method: "GET" })
	.validator(clinicRequest<{ id: string }>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		try {
			return await getPatient(repositories(), context, data.input);
		} catch (error) {
			if (error instanceof DomainError && error.code === "not_found") throw notFound();
			throw error;
		}
	});

export const addPatient = createServerFn({ method: "POST" })
	.validator(clinicRequest<CreatePatientInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => createPatient(repositories(), context, data.input));
	});

export const savePatient = createServerFn({ method: "POST" })
	.validator(clinicRequest<UpdatePatientInput>())
	.handler(async ({ data }) => {
		const context = await requireClinicContext(data.clinicSlug);
		return runAction(() => updatePatient(repositories(), context, data.input));
	});
