import { z } from "zod";
import { newId } from "../domain/id.ts";
import type { PaymentMethod, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	activeFlag,
	assertNameAvailable,
	type ListFilter,
	listFilter,
	recordId,
	recordName,
} from "./shared.ts";

type Repos = Pick<Repositories, "paymentMethods">;

const DUPLICATE = "Já existe uma forma de pagamento com esse nome.";
const NOT_FOUND = "Forma de pagamento não encontrada.";

export const createPaymentMethodInput = z.object({ name: recordName });
export const renamePaymentMethodInput = z.object({ id: recordId, name: recordName });
export const setPaymentMethodActiveInput = z.object({
	id: recordId,
	active: activeFlag,
});

export type CreatePaymentMethodInput = z.input<typeof createPaymentMethodInput>;
export type RenamePaymentMethodInput = z.input<typeof renamePaymentMethodInput>;
export type SetPaymentMethodActiveInput = z.input<typeof setPaymentMethodActiveInput>;

export async function listPaymentMethods(
	repos: Repos,
	context: ClinicContext,
	rawFilter?: ListFilter,
): Promise<PaymentMethod[]> {
	const { activeOnly } = listFilter.parse(rawFilter);
	const items = await repos.paymentMethods.list(context.clinic.id);
	return activeOnly ? items.filter((item) => item.active) : items;
}

/** New items go to the end of the list. */
export async function createPaymentMethod(
	repos: Repos,
	context: ClinicContext,
	rawInput: CreatePaymentMethodInput,
): Promise<{ id: string }> {
	const { name } = createPaymentMethodInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const existing = await repos.paymentMethods.list(clinicId);
	assertNameAvailable(existing, name, null, DUPLICATE);
	const sortOrder = Math.max(0, ...existing.map((item) => item.sortOrder)) + 1;
	const id = newId();
	await repos.paymentMethods.insert(clinicId, { id, name, sortOrder, active: true });
	return { id };
}

export async function renamePaymentMethod(
	repos: Repos,
	context: ClinicContext,
	rawInput: RenamePaymentMethodInput,
): Promise<void> {
	const { id, name } = renamePaymentMethodInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const paymentMethod = await repos.paymentMethods.findById(clinicId, id);
	if (!paymentMethod) throw new DomainError("not_found", NOT_FOUND);
	assertNameAvailable(await repos.paymentMethods.list(clinicId), name, id, DUPLICATE);
	await repos.paymentMethods.update(clinicId, id, { name });
}

/** Inactive items leave the pickers but stay on the records that use them. */
export async function setPaymentMethodActive(
	repos: Repos,
	context: ClinicContext,
	rawInput: SetPaymentMethodActiveInput,
): Promise<void> {
	const { id, active } = setPaymentMethodActiveInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const paymentMethod = await repos.paymentMethods.findById(clinicId, id);
	if (!paymentMethod) throw new DomainError("not_found", NOT_FOUND);
	await repos.paymentMethods.update(clinicId, id, { active });
}
