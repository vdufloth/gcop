import { z } from "zod";
import { newId } from "../domain/id.ts";
import type { Partner, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	type ListFilter,
	listFilter,
	rateBps,
	recordId,
	recordName,
} from "./shared.ts";

type Repos = Pick<Repositories, "transaction">;

const NOT_FOUND = "Parceiro não encontrado.";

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
	repos: Pick<Repositories, "partners">,
	context: ClinicContext,
	rawFilter?: ListFilter,
): Promise<Partner[]> {
	const { activeOnly } = listFilter.parse(rawFilter);
	const partners = await repos.partners.list(context.clinic.id);
	return activeOnly ? partners.filter((partner) => partner.active) : partners;
}

/** A name already in use (case and accents ignored) is refused by the repository. */
export async function createPartner(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const input = createPartnerInput.parse(rawInput);
	const id = newId();
	await repos.transaction((tx) =>
		tx.partners.insert(context.clinic.id, { id, ...input, active: true }),
	);
	return { id };
}

/**
 * Renames a partner or changes its commission rate. The new rate applies to
 * appointments created from now on; existing appointments keep the rate frozen on them.
 */
export async function updatePartner(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, ...changes } = updatePartnerInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const partner = await tx.partners.findById(clinicId, id);
		if (!partner) throw new DomainError("not_found", NOT_FOUND);
		await tx.partners.update(clinicId, id, changes);
	});
}

/** Inactive partners leave the pickers but stay on their appointments and reports. */
export async function setPartnerActive(
	repos: Repos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, active } = setPartnerActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const partner = await tx.partners.findById(clinicId, id);
		if (!partner) throw new DomainError("not_found", NOT_FOUND);
		await tx.partners.update(clinicId, id, { active });
	});
}
