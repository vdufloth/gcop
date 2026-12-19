import { z } from "zod";
import { firstDayOf, lastDayOf, type YearMonth } from "../domain/dates.ts";
import {
	type ReceiptBreakdown,
	receiptBreakdown,
	type Settlement,
	settlement,
} from "../domain/entry.ts";
import { newId } from "../domain/id.ts";
import type { Cents } from "../domain/money.ts";
import type { NewReceipt, ReceiptListItem, Repositories } from "../ports/index.ts";
import { type ClinicContext, DomainError } from "./context.ts";
import {
	currentMonth,
	isoDate,
	linkable,
	optionalId,
	optionalMonth,
	optionalText,
	recordId,
} from "./shared.ts";

type Repos = Pick<Repositories, "entries" | "receipts" | "paymentMethods">;
type WriteRepos = Pick<Repositories, "transaction">;

const NOT_FOUND = "Recebimento não encontrado.";
const ENTRY_NOT_FOUND = "Lançamento não encontrado.";
const PAYMENT_METHOD = {
	missing: "Forma de pagamento não encontrada.",
	inactive: "Essa forma de pagamento está inativa. Escolha outra.",
};

const receiptFields = {
	date: isoDate,
	/**
	 * May be greater than the entry's balance: overpayment is allowed, as it was
	 * in the spreadsheet. The screen warns before saving (`overpaymentCents`).
	 */
	amountCents: z
		.number({ error: "Informe o valor." })
		.int("Valor inválido.")
		.positive("O valor do recebimento deve ser maior que zero."),
	paymentMethodId: optionalId,
	notes: optionalText,
};

export const registerReceiptInput = z.object({ entryId: recordId, ...receiptFields });
export const updateReceiptInput = z.object({ id: recordId, ...receiptFields });
export const deleteReceiptInput = z.object({ id: recordId });
export const listReceiptsInput = z.object({ month: optionalMonth }).default({});

export type RegisterReceiptInput = z.input<typeof registerReceiptInput>;
export type UpdateReceiptInput = z.input<typeof updateReceiptInput>;
export type DeleteReceiptInput = z.input<typeof deleteReceiptInput>;
export type ListReceiptsInput = z.input<typeof listReceiptsInput>;

/** A receipt with its cash-basis tax, commission and profit. */
export interface ReceiptView extends ReceiptListItem {
	breakdown: ReceiptBreakdown;
}

export interface ReceiptTotals {
	count: number;
	receivedCents: Cents;
	taxCents: Cents;
	commissionCents: Cents;
	profitCents: Cents;
}

export interface ReceiptMonth {
	month: YearMonth;
	/** Newest first. */
	receipts: ReceiptView[];
	totals: ReceiptTotals;
}

/** Adds the cash-basis breakdown, computed with the rates frozen on the entry. */
export function receiptView(receipt: ReceiptListItem): ReceiptView {
	return {
		...receipt,
		breakdown: receiptBreakdown(receipt.entry, receipt.amountCents),
	};
}

function totalsOf(receipts: ReceiptView[]): ReceiptTotals {
	const totals: ReceiptTotals = {
		count: receipts.length,
		receivedCents: 0,
		taxCents: 0,
		commissionCents: 0,
		profitCents: 0,
	};
	for (const receipt of receipts) {
		totals.receivedCents += receipt.amountCents;
		totals.taxCents += receipt.breakdown.taxCents;
		totals.commissionCents += receipt.breakdown.commissionCents;
		totals.profitCents += receipt.breakdown.profitCents;
	}
	return totals;
}

/**
 * Checks the payment method of a receipt against the clinic. `linkedId` is the
 * one the receipt already had, which may be inactive by now.
 */
async function assertPaymentMethod(
	repos: Repos,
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
	entry: { id: string; amountCents: Cents },
): Promise<Settlement> {
	const receivedCents = await repos.receipts.receivedFor(clinicId, entry.id);
	return settlement(entry.amountCents, receivedCents);
}

async function findReceiptWithEntry(repos: Repos, clinicId: string, receiptId: string) {
	const receipt = await repos.receipts.findById(clinicId, receiptId);
	if (!receipt) throw new DomainError("not_found", NOT_FOUND);
	const entry = await repos.entries.findById(clinicId, receipt.entryId);
	if (!entry) throw new DomainError("not_found", ENTRY_NOT_FOUND);
	return { receipt, entry };
}

/**
 * Receipts of a month (by receipt date; default: the clinic's current month),
 * newest first, with the month's totals.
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
	return { month, receipts, totals: totalsOf(receipts) };
}

/**
 * Records one payment (or installment) of an entry and returns its new balance.
 *
 * Example: `registerReceipt(repos, context, { entryId, date: "2027-03-10",
 * amountCents: 20_000 })` → `{ id, settlement: { status: "partial", ... } }`.
 */
export async function registerReceipt(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ id: string; settlement: Settlement }> {
	const input = registerReceiptInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const entry = await tx.entries.findById(clinicId, input.entryId);
		if (!entry) throw new DomainError("not_found", ENTRY_NOT_FOUND);
		await assertPaymentMethod(tx, clinicId, input.paymentMethodId, null);

		const receipt: NewReceipt = { id: newId(), ...input };
		await tx.receipts.insert(clinicId, receipt);
		return { id: receipt.id, settlement: await settlementOf(tx, clinicId, entry) };
	});
}

/**
 * Changes the date, amount, payment method or notes of a receipt. The entry it
 * belongs to cannot change: delete it and register it on the right entry.
 */
export async function updateReceipt(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ settlement: Settlement }> {
	const { id, ...changes } = updateReceiptInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const { receipt, entry } = await findReceiptWithEntry(tx, clinicId, id);
		await assertPaymentMethod(
			tx,
			clinicId,
			changes.paymentMethodId,
			receipt.paymentMethodId,
		);
		await tx.receipts.update(clinicId, id, changes);
		return { settlement: await settlementOf(tx, clinicId, entry) };
	});
}

/** Removes a receipt; the entry's balance goes back up by its amount. */
export async function deleteReceipt(
	repos: WriteRepos,
	context: ClinicContext,
	rawInput: unknown,
): Promise<{ settlement: Settlement }> {
	const { id } = deleteReceiptInput.parse(rawInput);
	const clinicId = context.clinic.id;
	return repos.transaction(async (tx) => {
		const { entry } = await findReceiptWithEntry(tx, clinicId, id);
		await tx.receipts.delete(clinicId, id);
		return { settlement: await settlementOf(tx, clinicId, entry) };
	});
}
