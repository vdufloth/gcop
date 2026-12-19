import { z } from "zod";
import { isIsoDate } from "../domain/dates.ts";
import { type Settlement, settlement } from "../domain/entry.ts";
import { newId } from "../domain/id.ts";
import type { Repositories } from "../ports/repositories.ts";
import { type ClinicContext, DomainError } from "./context.ts";

export const registerReceiptInput = z.object({
	entryId: z.string().min(1),
	date: z.string().refine(isIsoDate, "Data inválida."),
	amountCents: z.number().int().positive(),
	paymentMethodId: z
		.string()
		.nullish()
		.transform((value) => value || null),
	notes: z
		.string()
		.trim()
		.max(2000)
		.nullish()
		.transform((value) => value || null),
});

export type RegisterReceiptInput = z.input<typeof registerReceiptInput>;

/** Records one payment (or installment) of an entry and returns its new balance. */
export async function registerReceipt(
	repos: Pick<Repositories, "entries" | "receipts">,
	context: ClinicContext,
	rawInput: RegisterReceiptInput,
): Promise<{ id: string; settlement: Settlement }> {
	const input = registerReceiptInput.parse(rawInput);
	const clinicId = context.clinic.id;

	const entry = await repos.entries.findById(clinicId, input.entryId);
	if (!entry) throw new DomainError("not_found", "Lançamento não encontrado.");

	const id = newId();
	await repos.receipts.insert(clinicId, { id, ...input });
	const receivedCents = await repos.receipts.receivedFor(clinicId, entry.id);
	return { id, settlement: settlement(entry.amountCents, receivedCents) };
}
