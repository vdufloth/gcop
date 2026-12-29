import { z } from "zod";
import type { YearMonth } from "../domain/dates.ts";
import { newId } from "../domain/id.ts";
import type { Cents } from "../domain/money.ts";
import { partnerTransfers, transferLine } from "../domain/transfers.ts";
import type { Repositories, TransferPayment } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import { assertPaidDate } from "./expenses.ts";
import { readPeriodRecords } from "./period-records.ts";
import {
	assertSameVersion,
	assertSaved,
	clientId,
	isoDate,
	knownMonth,
	moneyCents,
	recordId,
	recordVersion,
} from "./shared.ts";

/*
 * "Repasse pago": one payment per partner and month. When the month's total
 * changes afterwards, the same payment is corrected; there is never a second.
 */

type WriteRepos = Pick<Repositories, "transaction">;
type Tx = Pick<
	Repositories,
	"partners" | "appointments" | "receipts" | "invoices" | "transferPayments"
>;

const paidAmount = moneyCents("Informe o valor pago.").positive(
	"O valor pago deve ser maior que zero.",
);

export const registerTransferPaymentInput = z.object({
	id: clientId,
	partnerId: recordId,
	/** The month of the transfer. */
	month: knownMonth,
	paidDate: isoDate,
	amountCents: paidAmount,
});
export const updateTransferPaymentInput = z.object({
	id: recordId,
	version: recordVersion,
	paidDate: isoDate,
	amountCents: paidAmount,
});
export const undoTransferPaymentInput = z.object({
	id: recordId,
	version: recordVersion,
});

export type RegisterTransferPaymentInput = z.input<typeof registerTransferPaymentInput>;
export type UpdateTransferPaymentInput = z.input<typeof updateTransferPaymentInput>;
export type UndoTransferPaymentInput = z.input<typeof undoTransferPaymentInput>;

/** What the clinic owes the partner for the month, as every screen counts it. */
async function transferOwed(
	tx: Tx,
	clinicId: string,
	partnerId: string,
	month: YearMonth,
): Promise<Cents> {
	const records = await readPeriodRecords(tx, clinicId, [month]);
	return transferLine(partnerTransfers({ month, ...records }), partnerId).transferCents;
}

async function findPayment(
	tx: Tx,
	clinicId: string,
	id: string,
): Promise<TransferPayment> {
	const payment = await tx.transferPayments.findById(clinicId, id);
	if (!payment) {
		throw new DomainError(
			"not_found",
			"Este pagamento já foi desfeito. Recarregue a página para conferir.",
		);
	}
	return payment;
}

/**
 * Records that the clinic paid a partner's transfer of a month. Idempotent on
 * `id`: a repeat writes nothing. A month with nothing to transfer, or already
 * paid, is refused.
 *
 * Example: `registerTransferPayment(repos, context, { partnerId, month: "2027-02",
 * paidDate: "2027-03-10", amountCents: 45_269 })` → `{ id }`.
 */
export async function registerTransferPayment(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string }> {
	const { id: sentId, ...payment } = registerTransferPaymentInput.parse(rawInput);
	assertPaidDate(payment.paidDate, context);
	const clinicId = context.clinic.id;
	const { partnerId, month } = payment;
	const id = sentId ?? newId();
	await repos.transaction(async (tx) => {
		if (sentId && (await tx.transferPayments.findById(clinicId, sentId))) return;
		if (!(await tx.partners.findById(clinicId, partnerId))) {
			throw new DomainError("invalid", "Parceiro não encontrado.");
		}
		if (await tx.transferPayments.findOf(clinicId, partnerId, month)) {
			throw new DomainError(
				"conflict",
				"Este repasse já tem um pagamento registrado. Recarregue para ver a versão atual.",
			);
		}
		if ((await transferOwed(tx, clinicId, partnerId, month)) <= 0) {
			throw new DomainError("invalid", "Não há repasse a pagar neste mês.");
		}
		await tx.transferPayments.insert(clinicId, { id, ...payment });
	});
	return { id };
}

/**
 * Corrects the date or the amount of a payment, also when the month's total
 * changed after it: the difference goes into this same payment.
 */
export async function updateTransferPayment(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version, ...changes } = updateTransferPaymentInput.parse(rawInput);
	assertPaidDate(changes.paidDate, context);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const payment = await findPayment(tx, clinicId, id);
		assertSameVersion(payment.version, version);
		assertSaved(await tx.transferPayments.update(clinicId, id, changes, version));
	});
}

/** Undoes a payment: the transfer is to be paid again, and back in its own month. */
export async function undoTransferPayment(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<void> {
	const { id, version } = undoTransferPaymentInput.parse(rawInput);
	const clinicId = context.clinic.id;
	await repos.transaction(async (tx) => {
		const payment = await findPayment(tx, clinicId, id);
		assertSameVersion(payment.version, version);
		assertSaved(await tx.transferPayments.delete(clinicId, id, version));
	});
}
