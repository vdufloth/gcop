import { receiptTermsOf } from "../domain/entry.ts";
import { newId } from "../domain/id.ts";
import type {
	EntryChanges,
	EntryRecord,
	InvoiceSource,
	NewEntry,
	Repositories,
} from "../ports/index.ts";
import { commissionRateFor } from "./commission-rate.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	createEntryInput,
	type EntryFields,
	entryIdInput,
	type ReceivedNow,
	updateEntryInput,
} from "./entry-inputs.ts";
import { ENTRY_NOT_FOUND } from "./entry-queries.ts";
import { assertInvoiceMarkStays, assertNoInvoices, issueWith } from "./invoices.ts";
import { assertPaymentMethod } from "./receipts.ts";
import {
	assertRecordDate,
	assertSameVersion,
	assertSaved,
	linkable,
} from "./shared.ts";

/* Writing entries. Reading them is in `entry-queries.ts`. */

/** What checking and writing an entry reads; always inside a transaction. */
type WriteRepos = Pick<
	Repositories,
	| "entries"
	| "receipts"
	| "invoices"
	| "clinicalNotes"
	| "partners"
	| "patients"
	| "procedures"
	| "paymentMethods"
>;
type Transactional = Pick<Repositories, "transaction">;

const PROCEDURE = {
	missing: "Procedimento não encontrado.",
	inactive: "Esse procedimento está inativo. Escolha outro.",
};
const PATIENT = {
	missing: "Paciente não encontrado.",
	inactive: "Esse paciente está inativo. Reative o cadastro ou escolha outro.",
};

/** An entry as what an invoice is for. */
function sourceOf(entryId: string): InvoiceSource {
	return { of: "entry", entryId };
}

/** Material is passed on out of what was billed, so it cannot be more than that. */
function assertMaterialFits(input: EntryFields): void {
	if (input.materialCents <= input.amountCents) return;
	throw new DomainError(
		"invalid",
		"O material a repassar não pode ser maior que o valor do atendimento.",
	);
}

/** The patient and the procedure must be of the clinic, and active unless already linked. */
async function assertLinks(
	repos: WriteRepos,
	clinicId: string,
	input: EntryFields,
	previous: EntryRecord | null,
): Promise<void> {
	linkable(
		await repos.patients.findById(clinicId, input.patientId),
		previous?.patientId === input.patientId,
		PATIENT,
	);
	if (input.procedureId === null) return;
	linkable(
		await repos.procedures.findById(clinicId, input.procedureId),
		previous?.procedureId === input.procedureId,
		PROCEDURE,
	);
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
	await assertLinks(repos, clinicId, input, previous);
	return {
		date: input.date,
		patientId: input.patientId,
		procedureId: input.procedureId,
		partnerId: input.partnerId,
		amountCents: input.amountCents,
		hasInvoice: input.hasInvoice,
		materialCents: input.materialCents,
		notes: input.notes,
		commissionRateBps: await commissionRateFor(repos, clinicId, input, previous),
	};
}

/** The receipt of a "recebido agora": dated as the entry, with its terms frozen. */
async function receiveNow(
	repos: WriteRepos,
	clinicId: string,
	entry: NewEntry,
	received: ReceivedNow,
): Promise<void> {
	await assertPaymentMethod(repos, clinicId, received.paymentMethodId, null);
	await repos.receipts.insert(clinicId, {
		id: received.id ?? newId(),
		entryId: entry.id,
		date: entry.date,
		amountCents: received.amountCents,
		paymentMethodId: received.paymentMethodId,
		notes: null,
		terms: receiptTermsOf(entry),
	});
}

/**
 * Creates a revenue entry, freezing the clinic's tax rate and the partner's
 * commission rate on it. With `receivedNow` it also registers a receipt dated
 * as the entry, and with `invoice` the invoice issued for it, in the same
 * transaction: all of them are saved or none is.
 *
 * Idempotent on `id`: a repeat with an id this clinic already has answers that
 * entry and writes nothing (a double tap, a retry after a lost answer). An id
 * that belongs to another clinic is refused.
 *
 * Example: `createEntry(repos, context, { date: "2027-03-10", patientId,
 * partnerId, amountCents: 40_000, hasInvoice: true })` → `{ id }`.
 */
export async function createEntry(
	repos: Transactional,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const { id: sentId, receivedNow, ...input } = createEntryInput.parse(rawInput);
	assertRecordDate(input.date, context);
	const clinicId = context.clinic.id;
	const id = sentId ?? newId();
	await repos.transaction(async (tx) => {
		if (sentId && (await tx.entries.findById(clinicId, sentId))) return;
		const changes = await entryChanges(tx, clinicId, input, null);
		const entry: NewEntry = {
			id,
			taxRateBps: context.clinic.taxRateBps,
			...changes,
		};
		await tx.entries.insert(clinicId, entry);
		if (receivedNow) await receiveNow(tx, clinicId, entry, receivedNow);
		const { hasInvoice } = entry;
		await issueWith(tx, context, { source: sourceOf(id), hasInvoice }, input.invoice);
	});
	return { id };
}

/**
 * Edits an entry. The tax rate frozen at creation never changes (turning the
 * invoice on or off applies that same rate). The commission rate stays frozen
 * while the partner is the same; another partner brings its current rate; a
 * rate typed for this entry wins.
 *
 * Receipts already registered keep the terms they froze: the edit changes the
 * forecast and the receipts registered from now on. `version` must be the one
 * the caller loaded; otherwise the edit is refused (changed elsewhere).
 */
export async function updateEntry(
	repos: Transactional,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, ...input } = updateEntryInput.parse(rawInput);
	assertRecordDate(input.date, context);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const previous = await tx.entries.findById(clinicId, id);
		if (!previous) throw new DomainError("not_found", ENTRY_NOT_FOUND);
		assertSameVersion(previous.version, version);
		const changes = await entryChanges(tx, clinicId, input, previous);
		await assertNoteStaysWithPatient(tx, context, previous, changes.patientId);
		await assertInvoiceMarkStays(tx, clinicId, sourceOf(id), {
			from: previous.hasInvoice,
			to: changes.hasInvoice,
		});
		assertSaved(await tx.entries.update(clinicId, id, changes, version));
		const { hasInvoice } = changes;
		await issueWith(tx, context, { source: sourceOf(id), hasInvoice }, input.invoice);
	});
}

/** A clinical note is about the patient it was written for: it never changes hands. */
async function assertNoteStaysWithPatient(
	repos: Pick<Repositories, "clinicalNotes">,
	{ clinic, today }: ClinicContext,
	previous: EntryRecord,
	patientId: string,
): Promise<void> {
	if (previous.patientId === patientId) return;
	const note = await repos.clinicalNotes.findByEntry(clinic.id, previous.id);
	if (!note) return;
	const refusal =
		"Este atendimento tem anotação clínica: o paciente não pode ser trocado.";
	throw new DomainError(
		"invalid",
		note.writtenOn === today
			? `${refusal} Se foi engano, exclua a anotação ainda hoje e troque o paciente.`
			: refusal,
	);
}

/**
 * Deletes an entry that has no receipts, no invoices, no follow-ups and no clinical note;
 * with any of them it is refused, so money and history never vanish silently.
 */
export async function deleteEntry(
	repos: Transactional,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id } = entryIdInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const entry = await tx.entries.findById(clinicId, id);
		if (!entry) throw new DomainError("not_found", ENTRY_NOT_FOUND);
		await assertNothingLinked(tx, context, id);
		await tx.entries.delete(clinicId, id);
	});
}

/** Receipts and follow-ups must be removed by hand before their entry; a note stays. */
async function assertNothingLinked(
	repos: Pick<Repositories, "receipts" | "invoices" | "followUps" | "clinicalNotes">,
	{ clinic: { id: clinicId }, today }: ClinicContext,
	entryId: string,
): Promise<void> {
	if ((await repos.receipts.countFor(clinicId, entryId)) > 0) {
		throw new DomainError(
			"invalid",
			"Este atendimento tem recebimentos. Exclua os recebimentos antes de excluir o atendimento.",
		);
	}
	await assertNoInvoices(repos, clinicId, sourceOf(entryId), "atendimento");
	if ((await repos.followUps.count(clinicId, { entryId })) > 0) {
		throw new DomainError(
			"invalid",
			"Este atendimento tem retornos vinculados. Exclua os retornos antes de excluir o atendimento.",
		);
	}
	const note = await repos.clinicalNotes.findByEntry(clinicId, entryId);
	if (note) {
		throw new DomainError(
			"invalid",
			note.writtenOn === today
				? "Este atendimento tem uma anotação clínica escrita hoje. Exclua a anotação antes de excluir o atendimento."
				: "Este atendimento tem anotação clínica e não pode ser excluído.",
		);
	}
}
