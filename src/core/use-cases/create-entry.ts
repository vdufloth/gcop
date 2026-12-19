import { z } from "zod";
import { isIsoDate } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import type { NewEntry, Repositories } from "../ports/repositories.ts";
import { type ClinicContext, DomainError } from "./context.ts";

const isoDate = z.string().refine(isIsoDate, "Data inválida.");
const cents = z.number().int();
const optionalText = z
	.string()
	.trim()
	.max(2000)
	.nullish()
	.transform((value) => value || null);

const common = {
	date: isoDate,
	partnerId: z
		.string()
		.nullish()
		.transform((value) => value || null),
	amountCents: cents.nonnegative(),
	hasInvoice: z.boolean(),
	materialCents: cents.nonnegative().default(0),
	/** Overrides the partner's current rate for this entry only. */
	commissionRateBps: z.number().int().min(0).max(10_000).optional(),
	notes: optionalText,
};

export const createEntryInput = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("appointment"),
		patientId: z.string().min(1),
		procedureId: z
			.string()
			.nullish()
			.transform((value) => value || null),
		...common,
	}),
	z.object({
		kind: z.literal("contract"),
		payerId: z.string().min(1),
		description: optionalText,
		durationMinutes: z.number().int().positive().nullish(),
		...common,
	}),
]);

export type CreateEntryInput = z.input<typeof createEntryInput>;

/**
 * Creates a revenue entry, freezing the clinic's tax rate and the partner's
 * commission rate on it.
 */
export async function createEntry(
	repos: Pick<Repositories, "entries" | "partners">,
	context: ClinicContext,
	rawInput: CreateEntryInput,
): Promise<{ id: string }> {
	const input = createEntryInput.parse(rawInput);
	const clinicId = context.clinic.id;

	let commissionRateBps = 0;
	if (input.partnerId) {
		const partner = await repos.partners.findById(clinicId, input.partnerId);
		if (!partner) throw new DomainError("invalid", "Parceiro não encontrado.");
		commissionRateBps = input.commissionRateBps ?? partner.commissionRateBps;
	}

	const entry: NewEntry = {
		id: newId(),
		kind: input.kind,
		date: input.date,
		partnerId: input.partnerId,
		amountCents: input.amountCents,
		hasInvoice: input.hasInvoice,
		taxRateBps: context.clinic.taxRateBps,
		commissionRateBps,
		materialCents: input.materialCents,
		notes: input.notes,
		patientId: input.kind === "appointment" ? input.patientId : null,
		procedureId: input.kind === "appointment" ? input.procedureId : null,
		payerId: input.kind === "contract" ? input.payerId : null,
		description: input.kind === "contract" ? input.description : null,
		durationMinutes: input.kind === "contract" ? (input.durationMinutes ?? null) : null,
	};
	await repos.entries.insert(clinicId, entry);
	return { id: entry.id };
}
