import { z } from "zod";
import {
	receiptCommissionCents,
	receiptTermsOf,
	type Settlement,
	settlement,
} from "../domain/appointment.ts";
import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import type { Cents } from "../domain/money.ts";
import {
	type MethodTotal,
	type ReceiptTotals,
	receiptTotals,
	totalsByMethod,
} from "../domain/totals.ts";
import type { NewReceipt, ReceiptListItem, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	assertRecordDate,
	assertSameVersion,
	assertSaved,
	clientId,
	currentMonth,
	isoDate,
	linkable,
	moneyCents,
	notesText,
	optionalId,
	optionalMonth,
	recordId,
	recordVersion,
} from "./shared.ts";

type Repos = Pick<Repositories, "appointments" | "receipts" | "paymentMethods">;
type WriteRepos = Pick<Repositories, "transaction">;

const NOT_FOUND = "Recebimento não encontrado.";
const APPOINTMENT_NOT_FOUND = "Atendimento não encontrado.";
const PAYMENT_METHOD = {
	missing: "Forma de pagamento não encontrada.",
	inactive: "Essa forma de pagamento está inativa. Escolha outra.",
};

const receiptFields = {
	date: isoDate,
	/**
	 * May be greater than the appointment's balance: overpayment is allowed, as it was
	 * in the spreadsheet. The screen warns before saving (`receiptConcerns`).
	 */
	amountCents: moneyCents("Informe o valor.").positive(
		"O valor do recebimento deve ser maior que zero.",
	),
	paymentMethodId: optionalId,
	notes: notesText,
};

export const registerReceiptInput = z.object({
	id: clientId,
	appointmentId: recordId,
	...receiptFields,
});
export const updateReceiptInput = z.object({
	id: recordId,
	version: recordVersion,
	...receiptFields,
});
export const deleteReceiptInput = z.object({ id: recordId });
export const listReceiptsInput = z.object({ month: optionalMonth }).default({});

export type RegisterReceiptInput = z.input<typeof registerReceiptInput>;
export type UpdateReceiptInput = z.input<typeof updateReceiptInput>;
export type DeleteReceiptInput = z.input<typeof deleteReceiptInput>;
export type ListReceiptsInput = z.input<typeof listReceiptsInput>;

/** A receipt with its commission. */
export interface ReceiptView extends ReceiptListItem {
	commissionCents: Cents;
}

export type { MethodTotal, ReceiptTotals } from "../domain/totals.ts";

export interface ReceiptMonth {
	month: YearMonth;
	/** Newest first. */
	receipts: ReceiptView[];
	totals: ReceiptTotals;
	/** Received per payment method, largest first. */
	byMethod: MethodTotal[];
}

/** Adds the commission, computed with the terms frozen on the receipt. */
export function receiptView(receipt: ReceiptListItem): ReceiptView {
	return {
		...receipt,
		commissionCents: receiptCommissionCents(receipt.terms, receipt.amountCents),
	};
}

/**
 * Checks the payment method of a receipt against the clinic. `linkedId` is the
 * one the receipt already had, which may be inactive by now.
 */
export async function assertPaymentMethod(
	repos: Pick<Repositories, "paymentMethods">,
	clinicId: string,
	paymentMethodId: string | null,
	linkedId: string | null,
): Promise<void> {
	if (paymentMethodId === null) return;
	const paymentMethod = await repos.paymentMethods.findById(clinicId, paymentMethodId);
	linkable(paymentMethod, paymentMethodId === linkedId, PAYMENT_METHOD);
}

async function settlementOf(
	repos: Repos,
	clinicId: string,
	appointment: { id: string; amountCents: Cents },
): Promise<Settlement> {
	const receivedCents = await repos.receipts.receivedFor(clinicId, appointment.id);
	return settlement(appointment.amountCents, receivedCents);
}

async function findReceiptWithAppointment(
	repos: Repos,
	clinicId: string,
	receiptId: string,
) {
	const receipt = await repos.receipts.findById(clinicId, receiptId);
	if (!receipt) throw new DomainError("not_found", NOT_FOUND);
	const appointment = await repos.appointments.findById(
		clinicId,
		receipt.appointmentId,
	);
	if (!appointment) throw new DomainError("not_found", APPOINTMENT_NOT_FOUND);
	return { receipt, appointment };
}

/**
 * Money received in a month, from appointments and from other revenue (by receipt
 * date; default: the clinic's current month),
 * newest first, with the month's totals and the totals per payment method.
 *
 * Example: `listReceipts(repos, context, { month: "2027-03" })`.
 */
export async function listReceipts(
	repos: Pick<Repositories, "receipts">,
	context: ClinicContext,
	rawInput?: unknown,
): Promise<ReceiptMonth> {
	const month = listReceiptsInput.parse(rawInput).month ?? currentMonth(context);
	const found = await repos.receipts.list(context.clinic.id, {
		from: firstDayOf(month),
		to: lastDayOf(month),
	});
	const receipts = found.map(receiptView).reverse();
	return {
		month,
		receipts,
		totals: receiptTotals(receipts),
		byMethod: totalsByMethod(receipts),
	};
}

/**
 * Records one payment (or installment) of an appointment and returns its new
 * balance. The receipt freezes the appointment's commission rate and partner of
 * this moment: editing the appointment later does not change it.
 *
 * Idempotent on `id`: a repeat with an id this clinic already has answers that
 * receipt and writes nothing. An id that belongs to another clinic is refused.
 *
 * Example: `registerReceipt(repos, context, { appointmentId, date: "2027-03-10",
 * amountCents: 20_000 })` → `{ id, settlement: { status: "partial", ... } }`.
 */
export async function registerReceipt(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string; settlement: Settlement }> {
	const { id: sentId, ...input } = registerReceiptInput.parse(rawInput);
	assertRecordDate(input.date, context);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const repeated = sentId ? await tx.receipts.findById(clinicId, sentId) : null;
		const appointmentId = repeated?.appointmentId ?? input.appointmentId;
		const appointment = await tx.appointments.findById(clinicId, appointmentId);
		if (!appointment) throw new DomainError("not_found", APPOINTMENT_NOT_FOUND);
		if (repeated) {
			return {
				id: repeated.id,
				settlement: await settlementOf(tx, clinicId, appointment),
			};
		}
		await assertPaymentMethod(tx, clinicId, input.paymentMethodId, null);

		const receipt: NewReceipt = {
			id: sentId ?? newId(),
			...input,
			terms: receiptTermsOf(appointment),
		};
		await tx.receipts.insert(clinicId, receipt);
		return {
			id: receipt.id,
			settlement: await settlementOf(tx, clinicId, appointment),
		};
	});
}

/**
 * Changes the date, amount, payment method or notes of a receipt. The appointment it
 * belongs to cannot change (delete it and register it on the right appointment), and
 * neither do the terms it froze. `version` must be the one the caller loaded.
 */
export async function updateReceipt(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ settlement: Settlement }> {
	const { id, version, ...changes } = updateReceiptInput.parse(rawInput);
	assertRecordDate(changes.date, context);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const { receipt, appointment } = await findReceiptWithAppointment(tx, clinicId, id);
		assertSameVersion(receipt.version, version);
		await assertPaymentMethod(
			tx,
			clinicId,
			changes.paymentMethodId,
			receipt.paymentMethodId,
		);
		assertSaved(await tx.receipts.update(clinicId, id, changes, version));
		return { settlement: await settlementOf(tx, clinicId, appointment) };
	});
}

/** Removes a receipt; the appointment's balance goes back up by its amount. */
export async function deleteReceipt(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ settlement: Settlement }> {
	const { id } = deleteReceiptInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const { appointment } = await findReceiptWithAppointment(tx, clinicId, id);
		await tx.receipts.delete(clinicId, id);
		return { settlement: await settlementOf(tx, clinicId, appointment) };
	});
}
