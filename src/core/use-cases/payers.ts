import { z } from "zod";
import { newId } from "../domain/id.ts";
import type { Payer, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	assertNameAvailable,
	type ListFilter,
	listFilter,
	optionalText,
	recordId,
	recordName,
} from "./shared.ts";

type Repos = Pick<Repositories, "payers">;

const DUPLICATE = "Já existe um pagador com esse nome.";
const NOT_FOUND = "Pagador não encontrado.";

export const createPayerInput = z.object({ name: recordName, notes: optionalText });
export const updatePayerInput = createPayerInput.extend({ id: recordId });
export const setPayerActiveInput = z.object({ id: recordId, active: activeFlag });

export type CreatePayerInput = z.input<typeof createPayerInput>;
export type UpdatePayerInput = z.input<typeof updatePayerInput>;
export type SetPayerActiveInput = z.input<typeof setPayerActiveInput>;

export async function listPayers(
	repos: Repos,
	context: ClinicContext,
	rawFilter?: ListFilter,
): Promise<Payer[]> {
	const { activeOnly } = listFilter.parse(rawFilter);
	const payers = await repos.payers.list(context.clinic.id);
	return activeOnly ? payers.filter((payer) => payer.active) : payers;
}

export async function createPayer(
	repos: Repos,
	context: ClinicContext,
	rawInput: CreatePayerInput,
): Promise<{ id: string }> {
	const input = createPayerInput.parse(rawInput);
	const clinicId = context.clinic.id;
	assertNameAvailable(await repos.payers.list(clinicId), input.name, null, DUPLICATE);
	const id = newId();
	await repos.payers.insert(clinicId, { id, ...input, active: true });
	return { id };
}

export async function updatePayer(
	repos: Repos,
	context: ClinicContext,
	rawInput: UpdatePayerInput,
): Promise<void> {
	const { id, ...changes } = updatePayerInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const payer = await repos.payers.findById(clinicId, id);
	if (!payer) throw new DomainError("not_found", NOT_FOUND);
	assertNameAvailable(await repos.payers.list(clinicId), changes.name, id, DUPLICATE);
	await repos.payers.update(clinicId, id, changes);
}

/** Inactive payers leave the pickers but stay on their entries. */
export async function setPayerActive(
	repos: Repos,
	context: ClinicContext,
	rawInput: SetPayerActiveInput,
): Promise<void> {
	const { id, active } = setPayerActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const payer = await repos.payers.findById(clinicId, id);
	if (!payer) throw new DomainError("not_found", NOT_FOUND);
	await repos.payers.update(clinicId, id, { active });
}
