import { z } from "zod";
import { issuedNow } from "./invoices.ts";
import {
	clientId,
	isoDate,
	moneyCents,
	notesText,
	optionalId,
	optionalMonth,
	rateBps,
	recordId,
	recordVersion,
	requiredId,
} from "./shared.ts";

/*
 * What the entry use cases accept. Kept apart from the use cases so each file
 * has one job: this one says what is valid, those apply the rules.
 */

/** How many open entries a search returns when the caller does not say. */
export const OPEN_ENTRIES_LIMIT = 20;
/** The most open entries one request may ask for. */
export const OPEN_ENTRIES_MAX = 500;

const entryFields = {
	date: isoDate,
	patientId: requiredId("Escolha o paciente."),
	procedureId: optionalId,
	partnerId: optionalId,
	/** Positive: an entry of zero would stay "em aberto" forever. */
	amountCents: moneyCents("Informe o valor.").positive(
		"O valor do atendimento deve ser maior que zero.",
	),
	hasInvoice: z.boolean({ error: "Informe se tem nota fiscal." }),
	materialCents: moneyCents("Informe o material a repassar.")
		.nonnegative("O material a repassar não pode ser negativo.")
		.default(0),
	/**
	 * Commission typed for this entry only. Absent: the partner's current rate on
	 * a new entry or a new partner, the frozen rate otherwise.
	 */
	commissionRateBps: rateBps.nullish(),
	notes: notesText,
	/** The invoice registered together with it. */
	invoice: issuedNow,
};

/**
 * "Recebido agora": a receipt registered together with the new entry, dated as
 * the entry. `id` makes a repeated request harmless, like the entry's own.
 */
const receivedNow = z
	.object({
		id: clientId,
		amountCents: moneyCents("Informe o valor recebido.").positive(
			"O valor do recebimento deve ser maior que zero.",
		),
		paymentMethodId: optionalId,
	})
	.nullish()
	.transform((value) => value ?? null);

/** What only a create carries: the id chosen by the caller and the receipt. */
const createOnly = { id: clientId, receivedNow };
/** What only an edit carries: which entry and the version the form loaded. */
const updateOnly = { id: recordId, version: recordVersion };

export const createEntryInput = z.object({ ...createOnly, ...entryFields });
export const updateEntryInput = z.object({ ...updateOnly, ...entryFields });
export const entryIdInput = z.object({ id: recordId });
export const listEntriesInput = z
	.object({
		month: optionalMonth,
		status: z
			.enum(["open", "partial", "paid"], { error: "Situação inválida." })
			.optional(),
		partnerId: recordId.optional(),
	})
	.default({});
export const listEntriesOfInput = z.object({ patientId: recordId });
export const listOpenEntriesInput = z
	.object({
		/** Part of the patient's name; empty lists everything. */
		query: z
			.string({ error: "Busca inválida." })
			.max(120, "Busca longa demais.")
			.default(""),
		limit: z
			.number({ error: "Limite inválido." })
			.int("Limite inválido.")
			.min(1, "Limite inválido.")
			.max(OPEN_ENTRIES_MAX, "Limite inválido.")
			.default(OPEN_ENTRIES_LIMIT),
	})
	.default({ query: "", limit: OPEN_ENTRIES_LIMIT });

export type CreateEntryInput = z.input<typeof createEntryInput>;
export type UpdateEntryInput = z.input<typeof updateEntryInput>;
export type EntryIdInput = z.input<typeof entryIdInput>;
export type ListEntriesInput = z.input<typeof listEntriesInput>;
export type ListEntriesOfInput = z.input<typeof listEntriesOfInput>;
export type ListOpenEntriesInput = z.input<typeof listOpenEntriesInput>;

/** The fields a create and an edit share, after validation. */
export type EntryFields = Omit<z.output<typeof createEntryInput>, "id" | "receivedNow">;
/** The receipt of a "recebido agora", after validation. */
export type ReceivedNow = NonNullable<z.output<typeof receivedNow>>;
