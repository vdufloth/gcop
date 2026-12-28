import { z } from "zod";
import type { ReceiptTerms } from "../domain/appointment.ts";
import type { IsoDate } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import type { Cents } from "../domain/money.ts";
import type {
	ExpectedRevenueItem,
	InvoiceSource,
	NewOtherRevenue,
	OtherRevenueItem,
	Repositories,
} from "../ports/index.ts";
import { commissionRateFor } from "./commission-rate.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertInvoiceMarkStays,
	assertNoInvoices,
	issuedNow,
	issueWith,
} from "./invoices.ts";
import { createPayer } from "./payers.ts";
import { assertPaymentMethod } from "./receipts.ts";
import {
	assertRecordDate,
	assertSameVersion,
	assertSaved,
	clientId,
	isoDate,
	linkable,
	moneyCents,
	notesText,
	optionalId,
	optionalText,
	rateBps,
	recordId,
	recordName,
	recordVersion,
} from "./shared.ts";

/*
 * Other revenue ("outra receita"): money from a payer, outside any appointment. It is
 * registered when it arrives or before, while it is expected ("a receber"), and
 * marked as received later. Only what arrived counts in lists and statements.
 */

type WriteRepos = Pick<Repositories, "transaction">;
type Tx = Pick<Repositories, "otherRevenues" | "partners">;

const NOT_FOUND = "Recebimento não encontrado.";
const PAYER = {
	missing: "Pagador não encontrado.",
	inactive: "Esse pagador está inativo. Escolha outro.",
};

const optionalDate = isoDate.nullish().transform((value) => value ?? null);

const amountCents = moneyCents("Informe o valor.").positive(
	"O valor do recebimento deve ser maior que zero.",
);

const commonFields = {
	payerId: optionalId,
	/** A payer to register together, instead of `payerId`. */
	newPayerName: recordName.nullish(),
	description: optionalText("A descrição deve"),
	/** When it arrived; absent while it is only expected. */
	date: optionalDate,
	expectedDate: optionalDate,
	amountCents,
	paymentMethodId: optionalId,
	/** Whether it should have an invoice; it can change at any time. */
	hasInvoice: z.boolean({ error: "Informe se tem nota fiscal." }),
	notes: notesText,
	/** The invoice registered together with it. */
	invoice: issuedNow,
};

/** What decides the commission; no edit changes it after the money arrives. */
const termFields = {
	partnerId: optionalId,
	/** Absent: the partner's current rate, or the one already frozen. */
	commissionRateBps: rateBps.nullish(),
};

export const createOtherRevenueInput = z.object({
	id: clientId,
	...commonFields,
	...termFields,
});
export const updateOtherRevenueInput = z.object({
	id: recordId,
	version: recordVersion,
	...commonFields,
	/** Left out when the money already arrived: the terms stay as they are. */
	terms: z.object(termFields).nullish(),
});
export const receiveOtherRevenueInput = z.object({
	id: recordId,
	version: recordVersion,
	date: isoDate,
	amountCents,
	paymentMethodId: optionalId,
	/** With less than expected: keep the difference as expected, under `restId`. */
	keepRest: z.boolean({ error: "Opção inválida." }).default(false),
	restId: clientId,
});
export const otherRevenueVersionInput = z.object({
	id: recordId,
	version: recordVersion,
});

export type CreateOtherRevenueInput = z.input<typeof createOtherRevenueInput>;
export type UpdateOtherRevenueInput = z.input<typeof updateOtherRevenueInput>;
export type ReceiveOtherRevenueInput = z.input<typeof receiveOtherRevenueInput>;
export type OtherRevenueVersionInput = z.input<typeof otherRevenueVersionInput>;

/** Money still to arrive, and whether its date has passed. */
export interface ExpectedRevenueView extends ExpectedRevenueItem {
	overdue: boolean;
}

export interface ExpectedRevenue {
	/** The earliest expected first. */
	items: ExpectedRevenueView[];
	totalCents: Cents;
}

/**
 * Everything still to arrive from payers, of any month.
 *
 * Example: `listExpectedRevenue(repos, context)` → `{ items: [{ payerName,
 * expectedDate: "2027-03-05", overdue: true, ... }], totalCents: 200_000 }`.
 */
export async function listExpectedRevenue(
	repos: Pick<Repositories, "otherRevenues">,
	context: ClinicContext,
): Promise<ExpectedRevenue> {
	const found = await repos.otherRevenues.listExpected(context.clinic.id);
	return {
		items: found.map((item) => ({
			...item,
			overdue: item.expectedDate < context.today,
		})),
		totalCents: found.reduce((total, item) => total + item.amountCents, 0),
	};
}

/** Other revenue as what an invoice is for. */
function sourceOf(revenueId: string): InvoiceSource {
	return { of: "other", revenueId };
}

interface Dates {
	date: IsoDate | null;
	expectedDate: IsoDate | null;
}

/** It arrived on a day, or is expected on one; both must be plausible dates. */
function assertDates({ date, expectedDate }: Dates, context: ClinicContext): void {
	if (date === null && expectedDate === null) {
		throw new DomainError(
			"invalid",
			"Informe a data em que foi recebido ou a data prevista.",
		);
	}
	if (date !== null) assertRecordDate(date, context);
	if (expectedDate !== null) assertRecordDate(expectedDate, context, "expectedDate");
}

/** The payer to link: a new one, registered now, or one of the clinic's. */
async function payerFor(
	tx: Repositories,
	context: ClinicContext,
	input: { payerId: string | null; newPayerName?: string | null },
	linkedId: string | null,
): Promise<string> {
	if (input.newPayerName) {
		return (await createPayer(tx, context, { name: input.newPayerName })).id;
	}
	if (input.payerId === null) throw new DomainError("invalid", "Escolha o pagador.");
	const payer = await tx.payers.findById(context.clinic.id, input.payerId);
	return linkable(payer, input.payerId === linkedId, PAYER).id;
}

type TermsInput = z.output<z.ZodObject<typeof termFields>>;

async function termsFor(
	tx: Tx,
	clinicId: string,
	input: TermsInput,
	previous: OtherRevenueItem | null,
): Promise<ReceiptTerms> {
	return {
		partnerId: input.partnerId,
		commissionRateBps: await commissionRateFor(
			tx,
			clinicId,
			input,
			previous?.terms ?? null,
		),
	};
}

async function findRevenue(
	tx: Tx,
	clinicId: string,
	id: string,
	version: number,
): Promise<OtherRevenueItem> {
	const found = await tx.otherRevenues.findById(clinicId, id);
	if (!found) throw new DomainError("not_found", NOT_FOUND);
	assertSameVersion(found.version, version);
	return found;
}

/** The stored fields of a record, as an update writes them back. */
function fieldsOf(item: OtherRevenueItem): Omit<NewOtherRevenue, "id"> {
	const { payerId, description, date, expectedDate, amountCents: cents } = item;
	const { paymentMethodId, hasInvoice, notes, terms } = item;
	return {
		payerId,
		description,
		date,
		expectedDate,
		amountCents: cents,
		paymentMethodId,
		hasInvoice,
		notes,
		terms,
	};
}

/**
 * Registers other revenue, already received (`date`) or still expected
 * (`expectedDate`), freezing the partner's commission, with its invoice when
 * one was issued already. Idempotent on `id`, like `registerReceipt`.
 *
 * Example: `createOtherRevenue(repos, context, { payerId, description: "Horas de
 * março", expectedDate: "2027-04-05", amountCents: 200_000, hasInvoice: true })`.
 */
export async function createOtherRevenue(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const input = createOtherRevenueInput.parse(rawInput);
	const { id: sentId, payerId: chosenId, newPayerName, invoice, ...rest } = input;
	const { partnerId, commissionRateBps, ...fields } = rest;
	assertDates(fields, context);
	const clinicId = context.clinic.id;
	const id = sentId ?? newId();
	await repos.transaction(async (tx) => {
		if (sentId && (await tx.otherRevenues.findById(clinicId, sentId))) return;
		const payerId = await payerFor(
			tx,
			context,
			{ payerId: chosenId, newPayerName },
			null,
		);
		await assertPaymentMethod(tx, clinicId, fields.paymentMethodId, null);
		const terms = await termsFor(tx, clinicId, { partnerId, commissionRateBps }, null);
		await tx.otherRevenues.insert(clinicId, { id, payerId, ...fields, terms });
		const { hasInvoice } = fields;
		await issueWith(tx, context, { source: sourceOf(id), hasInvoice }, invoice);
	});
	return { id };
}

/**
 * Edits other revenue. Partner and commission (`terms`) can change
 * only while the money is expected: once it arrived they are what past months
 * were computed with, as in any receipt. Receiving is `receiveOtherRevenue`
 * and going back is `undoOtherRevenue`; an edit does neither.
 */
export async function updateOtherRevenue(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, terms, ...input } = updateOtherRevenueInput.parse(rawInput);
	const { payerId: chosenId, newPayerName, invoice, ...fields } = input;
	assertDates(fields, context);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const previous = await findRevenue(tx, clinicId, id, version);
		if ((previous.date === null) !== (fields.date === null)) {
			throw new DomainError(
				"invalid",
				"Para mudar entre recebido e a receber, use “Recebi” ou “Voltar para ‘A receber’”.",
			);
		}
		if (terms && previous.date !== null) {
			throw new DomainError(
				"invalid",
				"Parceiro e comissão não mudam depois de recebido. Volte para “A receber” antes.",
			);
		}
		await assertInvoiceMarkStays(tx, clinicId, sourceOf(id), {
			from: previous.hasInvoice,
			to: fields.hasInvoice,
		});
		const payerId = await payerFor(
			tx,
			context,
			{ payerId: chosenId, newPayerName },
			previous.payerId,
		);
		await assertPaymentMethod(
			tx,
			clinicId,
			fields.paymentMethodId,
			previous.paymentMethodId,
		);
		const kept = terms ? await termsFor(tx, clinicId, terms, previous) : previous.terms;
		assertSaved(
			await tx.otherRevenues.update(
				clinicId,
				id,
				{ payerId, ...fields, terms: kept },
				version,
			),
		);
		const { hasInvoice } = fields;
		await issueWith(tx, context, { source: sourceOf(id), hasInvoice }, invoice);
	});
}

/**
 * Marks expected money as received, with the amount that arrived. When it is
 * less than expected, `keepRest` leaves the difference as another record still
 * expected, on the same date and with the same terms; without it, the
 * difference is given up. When the invoices already cover the whole amount,
 * the rest has none to issue.
 *
 * An invoice belongs to one record, so when the invoices pass what arrived
 * without covering everything, the rest asks for an invoice of its whole value:
 * `restInvoicedCents` says how much of it they already cover, for the screen to warn.
 *
 * Example: 2.000,00 expected and 1.500,00 received with `keepRest` → one receipt
 * of 1.500,00 and 500,00 still expected.
 */
export async function receiveOtherRevenue(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ restInvoicedCents: Cents }> {
	const { id, version, keepRest, restId, ...received } =
		receiveOtherRevenueInput.parse(rawInput);
	assertRecordDate(received.date, context);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const previous = await findRevenue(tx, clinicId, id, version);
		if (previous.date !== null) {
			throw new DomainError("invalid", "Este valor já foi recebido.");
		}
		await assertPaymentMethod(
			tx,
			clinicId,
			received.paymentMethodId,
			previous.paymentMethodId,
		);
		const fields = fieldsOf(previous);
		assertSaved(
			await tx.otherRevenues.update(clinicId, id, { ...fields, ...received }, version),
		);
		const restCents = previous.amountCents - received.amountCents;
		if (!keepRest || restCents <= 0) return { restInvoicedCents: 0 };
		const invoiced = await tx.invoices.totalOf(clinicId, sourceOf(id));
		const covered = invoiced.amountCents >= previous.amountCents;
		await tx.otherRevenues.insert(clinicId, {
			...fields,
			id: restId ?? newId(),
			amountCents: restCents,
			hasInvoice: fields.hasInvoice && !covered,
		});
		const beyond = Math.max(0, invoiced.amountCents - received.amountCents);
		return { restInvoicedCents: covered ? 0 : beyond };
	});
}

/** Puts received money back as expected (a mistake); its date becomes the expected one if there was none. */
export async function undoOtherRevenue(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version } = otherRevenueVersionInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const previous = await findRevenue(tx, clinicId, id, version);
		if (previous.date === null) return;
		const changes = {
			...fieldsOf(previous),
			date: null,
			expectedDate: previous.expectedDate ?? previous.date,
		};
		assertSaved(await tx.otherRevenues.update(clinicId, id, changes, version));
	});
}

/** Deletes the record the caller saw: `version` refuses one received since. */
export async function deleteOtherRevenue(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version } = otherRevenueVersionInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const { date } = await findRevenue(tx, clinicId, id, version);
		const what = date === null ? "valor a receber" : "recebimento";
		await assertNoInvoices(tx, clinicId, sourceOf(id), what);
		await tx.otherRevenues.delete(clinicId, id);
	});
}
