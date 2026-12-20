import { z } from "zod";
import { MAX_DURATION_MINUTES } from "../domain/duration.ts";
import {
	clientId,
	isoDate,
	moneyCents,
	notesText,
	optionalId,
	optionalMonth,
	optionalText,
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

const INVALID_KIND = "Tipo de lançamento inválido.";

const commonFields = {
	date: isoDate,
	partnerId: optionalId,
	/** Positive: an entry of zero would stay "em aberto" forever. */
	amountCents: moneyCents("Informe o valor.").positive(
		"O valor do lançamento deve ser maior que zero.",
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
};

const appointmentFields = {
	kind: z.literal("appointment", { error: INVALID_KIND }),
	patientId: requiredId("Escolha o paciente."),
	procedureId: optionalId,
	...commonFields,
};

const contractFields = {
	kind: z.literal("contract", { error: INVALID_KIND }),
	payerId: requiredId("Escolha o pagador."),
	description: optionalText("A descrição deve"),
	durationMinutes: z
		.number({ error: "Duração inválida." })
		.int("Duração inválida.")
		.positive("Duração inválida.")
		.max(MAX_DURATION_MINUTES, "A duração máxima é de 744 horas (31 dias).")
		.nullish()
		.transform((value) => value ?? null),
	...commonFields,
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

export const createEntryInput = z.discriminatedUnion(
	"kind",
	[
		z.object({ ...createOnly, ...appointmentFields }),
		z.object({ ...createOnly, ...contractFields }),
	],
	{ error: INVALID_KIND },
);
export const updateEntryInput = z.discriminatedUnion(
	"kind",
	[
		z.object({ ...updateOnly, ...appointmentFields }),
		z.object({ ...updateOnly, ...contractFields }),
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
	[z.object({ patientId: recordId }), z.object({ payerId: recordId })],
	{ error: "Informe o paciente ou o pagador." },
);
export const listPayerEntriesInput = z
	.object({
		perPayer: z
			.number({ error: "Limite inválido." })
			.int("Limite inválido.")
			.min(1, "Limite inválido.")
			.max(50, "Limite inválido.")
			.default(5),
	})
	.default({ perPayer: 5 });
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
			.max(OPEN_ENTRIES_MAX, "Limite inválido.")
			.default(OPEN_ENTRIES_LIMIT),
	})
	.default({ query: "", limit: OPEN_ENTRIES_LIMIT });

export type CreateEntryInput = z.input<typeof createEntryInput>;
export type UpdateEntryInput = z.input<typeof updateEntryInput>;
export type EntryIdInput = z.input<typeof entryIdInput>;
export type ListEntriesInput = z.input<typeof listEntriesInput>;
export type ListEntriesOfInput = z.input<typeof listEntriesOfInput>;
export type ListPayerEntriesInput = z.input<typeof listPayerEntriesInput>;
export type ListOpenEntriesInput = z.input<typeof listOpenEntriesInput>;

/** The fields a create and an edit share, after validation. */
export type EntryFields = WithoutCreateOnly<z.output<typeof createEntryInput>>;
/** `Omit` applied to each kind, so the union of kinds survives. */
type WithoutCreateOnly<Fields> = Fields extends unknown
	? Omit<Fields, "id" | "receivedNow">
	: never;
/** The receipt of a "recebido agora", after validation. */
export type ReceivedNow = NonNullable<z.output<typeof receivedNow>>;
