import { z } from "zod";
import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import {
	commissionRateToFreeze,
	type Forecast,
	forecast,
	type Settlement,
	settlement,
} from "../domain/entry.ts";
import { newId } from "../domain/id.ts";
import type { BasisPoints, Cents } from "../domain/money.ts";
import { searchKey } from "../domain/text.ts";
import type {
	EntryChanges,
	EntryListItem,
	EntryRecord,
	Repositories,
} from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { type ReceiptView, receiptView } from "./receipts.ts";
import {
	currentMonth,
	isoDate,
	linkable,
	optionalId,
	optionalMonth,
	optionalText,
	rateBps,
	recordId,
} from "./shared.ts";

type ReadRepos = Pick<Repositories, "entries" | "receipts">;
type WriteRepos = Pick<
	Repositories,
	"entries" | "receipts" | "partners" | "patients" | "payers" | "procedures"
>;

const NOT_FOUND = "Lançamento não encontrado.";
const PARTNER = {
	missing: "Parceiro não encontrado.",
	inactive: "Esse parceiro está inativo. Escolha outro.",
};
const PROCEDURE = {
	missing: "Procedimento não encontrado.",
	inactive: "Esse procedimento está inativo. Escolha outro.",
};
const PAYER = {
	missing: "Pagador não encontrado.",
	inactive: "Esse pagador está inativo. Escolha outro.",
};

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

type EntryFields = z.output<typeof createEntryInput>;

/** An entry with the names it points to and its settlement. */
export interface EntryView extends EntryListItem {
	settlement: Settlement;
}

export interface EntryTotals {
	count: number;
	billedCents: Cents;
	/** Everything received for the listed entries, in any month. */
	receivedCents: Cents;
	/** Billed minus received; overpaid entries count as negative. */
	openCents: Cents;
}

export interface EntryMonth {
	month: YearMonth;
	/** Newest first, after the filters. */
	entries: EntryView[];
	/** Totals of the listed entries (the whole month when there is no filter). */
	totals: EntryTotals;
}

export interface EntryDetail {
	entry: EntryView;
	forecast: Forecast;
	/** Oldest first. */
	receipts: ReceiptView[];
}

function entryView(entry: EntryListItem): EntryView {
	return { ...entry, settlement: settlement(entry.amountCents, entry.receivedCents) };
}

function totalsOf(entries: EntryView[]): EntryTotals {
	const totals: EntryTotals = {
		count: entries.length,
		billedCents: 0,
		receivedCents: 0,
		openCents: 0,
	};
	for (const entry of entries) {
		totals.billedCents += entry.amountCents;
		totals.receivedCents += entry.settlement.receivedCents;
		totals.openCents += entry.settlement.openCents;
	}
	return totals;
}

/**
 * Entries of a month (by entry date; default: the clinic's current month),
 * newest first, optionally filtered by settlement status, kind and partner.
 *
 * Example: `listEntries(repos, context, { month: "2027-03", status: "open" })`.
 */
export async function listEntries(
	repos: Pick<Repositories, "entries">,
	context: ClinicContext,
	rawInput?: ListEntriesInput,
): Promise<EntryMonth> {
	const { status, kind, partnerId, ...input } = listEntriesInput.parse(rawInput);
	const month = input.month ?? currentMonth(context);
	const found = await repos.entries.list(context.clinic.id, {
		from: firstDayOf(month),
		to: lastDayOf(month),
		kind,
		partnerId,
		order: "newest",
	});
	const entries = found
		.map(entryView)
		.filter((entry) => status === undefined || entry.settlement.status === status);
	return { month, entries, totals: totalsOf(entries) };
}

/**
 * Every entry of one patient, of one payer, or of every payer (all contracts),
 * newest first.
 *
 * Example: `listEntriesOf(repos, context, { patientId })`.
 */
export async function listEntriesOf(
	repos: Pick<Repositories, "entries">,
	context: ClinicContext,
	rawInput: ListEntriesOfInput,
): Promise<EntryView[]> {
	const owner = listEntriesOfInput.parse(rawInput);
	const found = await repos.entries.list(context.clinic.id, {
		...owner,
		order: "newest",
	});
	return found.map(entryView);
}

/**
 * Entries of any month that still have a balance to receive, oldest first,
 * optionally narrowed by the patient's or payer's name (case and accents are
 * ignored). `hasMore` tells the list was cut at `limit`.
 *
 * Example: `listOpenEntries(repos, context, { query: "paciente", limit: 10 })`.
 */
export async function listOpenEntries(
	repos: Pick<Repositories, "entries">,
	context: ClinicContext,
	rawInput?: ListOpenEntriesInput,
): Promise<{ entries: EntryView[]; hasMore: boolean }> {
	const { query, limit } = listOpenEntriesInput.parse(rawInput);
	const term = searchKey(query);
	const found = await repos.entries.list(context.clinic.id, {
		withBalance: true,
		order: "oldest",
	});
	const matching = found.filter((entry) =>
		searchKey(entry.patientName ?? entry.payerName ?? "").includes(term),
	);
	return {
		entries: matching.slice(0, limit).map(entryView),
		hasMore: matching.length > limit,
	};
}

/** One entry with its forecast, settlement and receipts. */
export async function getEntry(
	repos: ReadRepos,
	context: ClinicContext,
	rawInput: EntryIdInput,
): Promise<EntryDetail> {
	const { id } = entryIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const entry = await repos.entries.findListItem(clinicId, id);
	if (!entry) throw new DomainError("not_found", NOT_FOUND);
	const receipts = await repos.receipts.list(clinicId, { entryId: id });
	return {
		entry: entryView(entry),
		forecast: forecast(entry),
		receipts: receipts.map(receiptView),
	};
}

/** A commission typed for an entry without a partner has no one to go to. */
function assertNoCommissionOverride(overrideBps: BasisPoints | null | undefined): void {
	if (overrideBps === null || overrideBps === undefined) return;
	throw new DomainError(
		"invalid",
		"Comissão informada sem parceiro. Escolha o parceiro ou apague a comissão.",
	);
}

/** Material is passed on out of what was billed, so it cannot be more than that. */
function assertMaterialFits(input: EntryFields): void {
	if (input.materialCents <= input.amountCents) return;
	throw new DomainError(
		"invalid",
		"O material a repassar não pode ser maior que o valor do lançamento.",
	);
}

/**
 * The commission rate to store. The partner must be of the clinic, and active
 * unless the entry already had it.
 */
async function commissionRateFor(
	repos: WriteRepos,
	clinicId: string,
	input: EntryFields,
	previous: EntryRecord | null,
): Promise<BasisPoints> {
	if (input.partnerId === null) {
		assertNoCommissionOverride(input.commissionRateBps);
		return 0;
	}
	const partner = linkable(
		await repos.partners.findById(clinicId, input.partnerId),
		previous?.partnerId === input.partnerId,
		PARTNER,
	);
	return commissionRateToFreeze({
		partner,
		overrideBps: input.commissionRateBps,
		previous,
	});
}

type KindFields = Pick<
	EntryChanges,
	"patientId" | "procedureId" | "payerId" | "description" | "durationMinutes"
>;

async function appointmentFieldsOf(
	repos: WriteRepos,
	clinicId: string,
	input: Extract<EntryFields, { kind: "appointment" }>,
	previous: EntryRecord | null,
): Promise<KindFields> {
	const patient = await repos.patients.findById(clinicId, input.patientId);
	if (!patient) throw new DomainError("invalid", "Paciente não encontrado.");
	if (input.procedureId !== null) {
		linkable(
			await repos.procedures.findById(clinicId, input.procedureId),
			previous?.procedureId === input.procedureId,
			PROCEDURE,
		);
	}
	return {
		patientId: input.patientId,
		procedureId: input.procedureId,
		payerId: null,
		description: null,
		durationMinutes: null,
	};
}

async function contractFieldsOf(
	repos: WriteRepos,
	clinicId: string,
	input: Extract<EntryFields, { kind: "contract" }>,
	previous: EntryRecord | null,
): Promise<KindFields> {
	linkable(
		await repos.payers.findById(clinicId, input.payerId),
		previous?.payerId === input.payerId,
		PAYER,
	);
	return {
		patientId: null,
		procedureId: null,
		payerId: input.payerId,
		description: input.description,
		durationMinutes: input.durationMinutes,
	};
}

/**
 * Everything of an entry that a create or an edit writes, with every id from
 * the client checked against the clinic. `previous` is the entry being edited.
 */
async function entryChanges(
	repos: WriteRepos,
	clinicId: string,
	input: EntryFields,
	previous: EntryRecord | null,
): Promise<EntryChanges> {
	assertMaterialFits(input);
	const kindFields =
		input.kind === "appointment"
			? await appointmentFieldsOf(repos, clinicId, input, previous)
			: await contractFieldsOf(repos, clinicId, input, previous);
	return {
		date: input.date,
		partnerId: input.partnerId,
		amountCents: input.amountCents,
		hasInvoice: input.hasInvoice,
		materialCents: input.materialCents,
		notes: input.notes,
		commissionRateBps: await commissionRateFor(repos, clinicId, input, previous),
		...kindFields,
	};
}

/**
 * Creates a revenue entry, freezing the clinic's tax rate and the partner's
 * commission rate on it.
 *
 * Example: `createEntry(repos, context, { kind: "appointment", date: "2027-03-10",
 * patientId, partnerId, amountCents: 40_000, hasInvoice: true })` → `{ id }`.
 */
export async function createEntry(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: CreateEntryInput,
): Promise<{ id: string }> {
	const input = createEntryInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const changes = await entryChanges(repos, clinicId, input, null);
	const id = newId();
	await repos.entries.insert(clinicId, {
		id,
		kind: input.kind,
		taxRateBps: context.clinic.taxRateBps,
		...changes,
	});
	return { id };
}

/**
 * Edits an entry. The tax rate frozen at creation never changes (turning the
 * invoice on or off applies that same rate). The commission rate stays frozen
 * while the partner is the same; another partner brings its current rate; a
 * rate typed for this entry wins. The kind cannot change.
 */
export async function updateEntry(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: UpdateEntryInput,
): Promise<void> {
	const { id, ...input } = updateEntryInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const previous = await repos.entries.findById(clinicId, id);
	if (!previous) throw new DomainError("not_found", NOT_FOUND);
	if (previous.kind !== input.kind) {
		throw new DomainError(
			"invalid",
			"O tipo do lançamento não pode ser alterado. Exclua e lance de novo.",
		);
	}
	const changes = await entryChanges(repos, clinicId, input, previous);
	await repos.entries.update(clinicId, id, changes);
}

/**
 * Deletes an entry that has no receipts and no follow-ups; with either, the
 * caller must remove them first, so money and history never vanish silently.
 */
export async function deleteEntry(
	repos: ReadRepos,
	context: ClinicContext,
	rawInput: EntryIdInput,
): Promise<void> {
	const { id } = entryIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	const entry = await repos.entries.findById(clinicId, id);
	if (!entry) throw new DomainError("not_found", NOT_FOUND);
	const receipts = await repos.receipts.list(clinicId, { entryId: id });
	if (receipts.length > 0) {
		throw new DomainError(
			"invalid",
			"Este lançamento tem recebimentos. Exclua os recebimentos antes de excluir o lançamento.",
		);
	}
	if ((await repos.entries.countFollowUps(clinicId, id)) > 0) {
		throw new DomainError(
			"invalid",
			"Este lançamento tem retornos vinculados. Exclua os retornos antes de excluir o lançamento.",
		);
	}
	await repos.entries.delete(clinicId, id);
}
