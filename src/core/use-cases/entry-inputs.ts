import { z } from "zod";
import {
	isoDate,
	optionalId,
	optionalMonth,
	optionalText,
	rateBps,
	recordId,
} from "./shared.ts";

/*
 * What the entry use cases accept. Kept apart from `entries.ts` so each file
 * has one job: this one says what is valid, that one applies the rules.
 */

/** How many open entries a search returns when the caller does not say. */
export const OPEN_ENTRIES_LIMIT = 20;

const INVALID_KIND = "Tipo de lançamento inválido.";

const commonFields = {
	date: isoDate,
	partnerId: optionalId,
	/** Positive: an entry of zero would stay "em aberto" forever. */
	amountCents: z
		.number({ error: "Informe o valor." })
		.int("Valor inválido.")
		.positive("O valor do lançamento deve ser maior que zero."),
	hasInvoice: z.boolean({ error: "Informe se tem nota fiscal." }),
	materialCents: z
		.number({ error: "Informe o material a repassar." })
		.int("Material a repassar inválido.")
		.nonnegative("O material a repassar não pode ser negativo.")
		.default(0),
	/**
	 * Commission typed for this entry only. Absent: the partner's current rate on
	 * a new entry or a new partner, the frozen rate otherwise.
	 */
	commissionRateBps: rateBps.nullish(),
	notes: optionalText,
};

const appointmentFields = {
	kind: z.literal("appointment", { error: INVALID_KIND }),
	patientId: z.string({ error: "Escolha o paciente." }).min(1, "Escolha o paciente."),
	procedureId: optionalId,
	...commonFields,
};

const contractFields = {
	kind: z.literal("contract", { error: INVALID_KIND }),
	payerId: z.string({ error: "Escolha o pagador." }).min(1, "Escolha o pagador."),
	description: optionalText,
	durationMinutes: z
		.number({ error: "Duração inválida." })
		.int("Duração inválida.")
		.positive("Duração inválida.")
		.nullish()
		.transform((value) => value ?? null),
	...commonFields,
};

export const createEntryInput = z.discriminatedUnion(
	"kind",
	[z.object(appointmentFields), z.object(contractFields)],
	{ error: INVALID_KIND },
);
export const updateEntryInput = z.discriminatedUnion(
	"kind",
	[
		z.object({ id: recordId, ...appointmentFields }),
		z.object({ id: recordId, ...contractFields }),
	],
	{ error: INVALID_KIND },
);
export const entryIdInput = z.object({ id: recordId });
export const listEntriesInput = z
	.object({
		month: optionalMonth,
		status: z
			.enum(["open", "partial", "paid"], { error: "Situação inválida." })
			.optional(),
		kind: z.enum(["appointment", "contract"], { error: INVALID_KIND }).optional(),
		partnerId: recordId.optional(),
	})
	.default({});
export const listEntriesOfInput = z.union(
	[
		z.object({ patientId: recordId }),
		z.object({ payerId: recordId }),
		/** Every contract entry, of every payer. */
		z.object({ kind: z.literal("contract") }),
	],
	{ error: "Informe o paciente, o pagador ou o tipo." },
);
export const listOpenEntriesInput = z
	.object({
		/** Part of the patient's or payer's name; empty lists everything. */
		query: z
			.string({ error: "Busca inválida." })
			.max(120, "Busca longa demais.")
			.default(""),
		limit: z
			.number({ error: "Limite inválido." })
			.int("Limite inválido.")
			.min(1, "Limite inválido.")
			.max(100, "Limite inválido.")
			.default(OPEN_ENTRIES_LIMIT),
	})
	.default({ query: "", limit: OPEN_ENTRIES_LIMIT });

export type CreateEntryInput = z.input<typeof createEntryInput>;
export type UpdateEntryInput = z.input<typeof updateEntryInput>;
export type EntryIdInput = z.input<typeof entryIdInput>;
export type ListEntriesInput = z.input<typeof listEntriesInput>;
export type ListEntriesOfInput = z.input<typeof listEntriesOfInput>;
export type ListOpenEntriesInput = z.input<typeof listOpenEntriesInput>;

/** A create or update input after validation. */
export type EntryFields = z.output<typeof createEntryInput>;
