import { z } from "zod";
import { newId } from "../domain/id.ts";
import type { Procedure, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	assertNameAvailable,
	type ListFilter,
	listFilter,
	recordId,
	recordName,
} from "./shared.ts";

type Repos = Pick<Repositories, "procedures">;

const DUPLICATE = "Já existe um procedimento com esse nome.";
const NOT_FOUND = "Procedimento não encontrado.";

export const createProcedureInput = z.object({ name: recordName });
export const renameProcedureInput = z.object({ id: recordId, name: recordName });
export const setProcedureActiveInput = z.object({ id: recordId, active: activeFlag });

export type CreateProcedureInput = z.input<typeof createProcedureInput>;
export type RenameProcedureInput = z.input<typeof renameProcedureInput>;
export type SetProcedureActiveInput = z.input<typeof setProcedureActiveInput>;

export async function listProcedures(
	repos: Repos,
	context: ClinicContext,
	rawFilter?: ListFilter,
): Promise<Procedure[]> {
	const { activeOnly } = listFilter.parse(rawFilter);
	const items = await repos.procedures.list(context.clinic.id);
	return activeOnly ? items.filter((item) => item.active) : items;
}

/** New items go to the end of the list. */
export async function createProcedure(
	repos: Repos,
	context: ClinicContext,
	rawInput: CreateProcedureInput,
): Promise<{ id: string }> {
	const { name } = createProcedureInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const existing = await repos.procedures.list(clinicId);
	assertNameAvailable(existing, name, null, DUPLICATE);
	const sortOrder = Math.max(0, ...existing.map((item) => item.sortOrder)) + 1;
	const id = newId();
	await repos.procedures.insert(clinicId, { id, name, sortOrder, active: true });
	return { id };
}

export async function renameProcedure(
	repos: Repos,
	context: ClinicContext,
	rawInput: RenameProcedureInput,
): Promise<void> {
	const { id, name } = renameProcedureInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const procedure = await repos.procedures.findById(clinicId, id);
	if (!procedure) throw new DomainError("not_found", NOT_FOUND);
	assertNameAvailable(await repos.procedures.list(clinicId), name, id, DUPLICATE);
	await repos.procedures.update(clinicId, id, { name });
}

/** Inactive items leave the pickers but stay on the records that use them. */
export async function setProcedureActive(
	repos: Repos,
	context: ClinicContext,
	rawInput: SetProcedureActiveInput,
): Promise<void> {
	const { id, active } = setProcedureActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const procedure = await repos.procedures.findById(clinicId, id);
	if (!procedure) throw new DomainError("not_found", NOT_FOUND);
	await repos.procedures.update(clinicId, id, { active });
}
