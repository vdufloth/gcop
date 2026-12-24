import { createServerFn } from "@tanstack/react-start";
import {
	type AddToothMarkInput,
	addToothMark,
	type FillMouthInput,
	fillMouth,
	listToothMarks,
	type PatientTeethInput,
	type SetPlaceInput,
	setPlace,
	type UndoFillInput,
	undoFill,
	type VoidToothMarkInput,
	voidToothMark,
} from "../core/use-cases/tooth-records.ts";
import { clinicRequest, orNotFound, runAction } from "./action.ts";
import { withClinic } from "./clinic-middleware.ts";
import { repositories } from "./session.ts";

/** Reads by the patient's id only: nothing about the teeth reaches an address. */
export const getTeethOf = createServerFn({ method: "GET" })
	.middleware([withClinic])
	.validator(clinicRequest<PatientTeethInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return orNotFound(() => listToothMarks(repositories(), context, data.input));
	});

export const markTooth = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<AddToothMarkInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => addToothMark(repositories(), context, data.input));
	});

export const voidMark = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<VoidToothMarkInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => voidToothMark(repositories(), context, data.input));
	});

export const savePlace = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<SetPlaceInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => setPlace(repositories(), context, data.input));
	});

export const saveMouth = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<FillMouthInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => fillMouth(repositories(), context, data.input));
	});

export const undoMouth = createServerFn({ method: "POST" })
	.middleware([withClinic])
	.validator(clinicRequest<UndoFillInput>())
	.handler(async ({ data, context: { clinicContext: context } }) => {
		return runAction(() => undoFill(repositories(), context, data.input));
	});
