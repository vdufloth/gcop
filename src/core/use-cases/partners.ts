import { z } from "zod";
import { newId } from "../domain/id.ts";
import type { Partner, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	assertNameAvailable,
	type ListFilter,
	listFilter,
	rateBps,
	recordId,
	recordName,
} from "./shared.ts";

type Repos = Pick<Repositories, "partners">;

const DUPLICATE = "Já existe um parceiro com esse nome.";

export const createPartnerInput = z.object({
	name: recordName,
	commissionRateBps: rateBps,
});
export const updatePartnerInput = createPartnerInput.extend({ id: recordId });
export const setPartnerActiveInput = z.object({ id: recordId, active: activeFlag });

export type CreatePartnerInput = z.input<typeof createPartnerInput>;
export type UpdatePartnerInput = z.input<typeof updatePartnerInput>;
export type SetPartnerActiveInput = z.input<typeof setPartnerActiveInput>;

export async function listPartners(
	repos: Repos,
	context: ClinicContext,
	rawFilter?: ListFilter,
): Promise<Partner[]> {
	const { activeOnly } = listFilter.parse(rawFilter);
	const partners = await repos.partners.list(context.clinic.id);
	return activeOnly ? partners.filter((partner) => partner.active) : partners;
}

export async function createPartner(
	repos: Repos,
	context: ClinicContext,
	rawInput: CreatePartnerInput,
): Promise<{ id: string }> {
	const input = createPartnerInput.parse(rawInput);
	const clinicId = context.clinic.id;
	assertNameAvailable(await repos.partners.list(clinicId), input.name, null, DUPLICATE);
	const id = newId();
	await repos.partners.insert(clinicId, { id, ...input, active: true });
	return { id };
}

/**
 * Renames a partner or changes its commission rate. The new rate applies to
 * entries created from now on; existing entries keep the rate frozen on them.
 */
export async function updatePartner(
	repos: Repos,
	context: ClinicContext,
	rawInput: UpdatePartnerInput,
): Promise<void> {
	const { id, ...changes } = updatePartnerInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const partner = await repos.partners.findById(clinicId, id);
	if (!partner) throw new DomainError("not_found", "Parceiro não encontrado.");
	assertNameAvailable(await repos.partners.list(clinicId), changes.name, id, DUPLICATE);
	await repos.partners.update(clinicId, id, changes);
}

/** Inactive partners leave the pickers but stay on their entries and reports. */
export async function setPartnerActive(
	repos: Repos,
	context: ClinicContext,
	rawInput: SetPartnerActiveInput,
): Promise<void> {
	const { id, active } = setPartnerActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const partner = await repos.partners.findById(clinicId, id);
	if (!partner) throw new DomainError("not_found", "Parceiro não encontrado.");
	await repos.partners.update(clinicId, id, { active });
}
