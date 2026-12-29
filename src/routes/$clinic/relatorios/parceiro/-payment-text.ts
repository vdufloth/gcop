import {
	formatDate,
	formatMonth,
	type IsoDate,
	monthOf,
	type YearMonth,
} from "../../../../core/domain/dates.ts";
import { type Cents, formatBRL } from "../../../../core/domain/money.ts";
import { counted } from "../../../../core/domain/text.ts";
import type {
	TransferPaid,
	TransferSettlement,
	TransferStatus,
} from "../../../../core/domain/transfer-payment.ts";
import type { TransferPaidView } from "../../../../core/use-cases/partner-reports.ts";

const STATUS_LABELS: Record<Exclude<TransferStatus, "none">, string> = {
	due: "A pagar",
	overdue: "Vencido",
	paid: "Pago",
	underpaid: "Pago a menos",
	overpaid: "Pago a mais",
};

/**
 * What the badge of a transfer says; null when there is nothing to pay.
 *
 * Example: five days past the due date → `"Vencido há 5 dias"`.
 */
export function statusLabel({ status, daysLate }: TransferSettlement): string | null {
	if (status === "none") return null;
	const label = STATUS_LABELS[status];
	return status === "overdue"
		? `${label} há ${counted(daysLate, "dia", "dias")}`
		: label;
}

/** "Falta R$ 1,00", "Faltam R$ 40,00": the verb follows the reais. */
function missing(cents: Cents): string {
	return `${cents < 200 ? "Falta" : "Faltam"} ${formatBRL(cents)}`;
}

/**
 * When a transfer falls or fell due.
 *
 * Example: `dueText("2027-03-10", "2027-03-15")` → `"Venceu em 10/03/2027"`.
 */
export function dueText(dueDate: IsoDate, today: IsoDate): string {
	if (dueDate === today) return "Vence hoje";
	return `${dueDate < today ? "Venceu" : "Vence"} em ${formatDate(dueDate)}`;
}

/**
 * The payment, or the due date while there is none; null when there is nothing
 * to pay.
 *
 * Example: `paidText(paid, today)` → `"Pago em 10/03/2027: R$ 412,69"`.
 */
export function paidText(
	{ payment, settlement }: TransferPaidView,
	today: IsoDate,
): string | null {
	if (payment) {
		return `Pago em ${formatDate(payment.paidDate)}: ${formatBRL(payment.amountCents)}`;
	}
	return settlement.status === "none" ? null : dueText(settlement.dueDate, today);
}

/**
 * How the payment differs from what the month adds up to now; null when it
 * does not (or there is no payment). It does not say why: the total may have
 * changed afterwards, or the amount been typed so.
 *
 * Example: `differenceText({ status: "underpaid", missingCents: 4000, … }, 45_269)` →
 * `"Faltam R$ 40,00 para o total do mês, que agora é R$ 452,69."`.
 */
export function differenceText(
	{ status, missingCents, excessCents }: TransferSettlement,
	totalCents: Cents,
): string | null {
	const total = `o total do mês, que agora é ${formatBRL(totalCents)}.`;
	if (status === "underpaid") return `${missing(missingCents)} para ${total}`;
	if (status === "overpaid") return `São ${formatBRL(excessCents)} a mais que ${total}`;
	return null;
}

/**
 * What the dialog says over a payment that is not the month's total any more.
 *
 * Example: `correctionText(settlement, 45_269)` → `"O total agora é R$ 452,69,
 * R$ 40,00 a mais que o valor pago. Se você já pagou a diferença, corrija o valor abaixo."`.
 */
export function correctionText(
	{ status, missingCents, excessCents }: TransferSettlement,
	totalCents: Cents,
): string | null {
	const total = `O total agora é ${formatBRL(totalCents)}`;
	if (status === "underpaid") {
		return `${total}, ${formatBRL(missingCents)} a mais que o valor pago. Se você já pagou a diferença, corrija o valor abaixo.`;
	}
	if (status === "overpaid") {
		return `${total}, ${formatBRL(excessCents)} a menos que o valor pago. Se a diferença já foi acertada, corrija o valor abaixo.`;
	}
	return null;
}

/**
 * Where a payment of `paidDate` counts in the cash flow.
 *
 * Example: `cashFlowText("2027-03-15")` → `"No fluxo de caixa, o repasse conta em
 * março de 2027, o mês do pagamento."`.
 */
export function cashFlowText(paidDate: IsoDate): string {
	return `No fluxo de caixa, o repasse conta em ${formatMonth(monthOf(paidDate))}, o mês do pagamento.`;
}

/**
 * A month that is not over may still add to the transfer after it is paid.
 *
 * Example: `openMonthText("2027-03", "2027-03-15")` → `"Este mês ainda não acabou: …"`.
 */
export function openMonthText(month: YearMonth, today: IsoDate): string | null {
	if (month < monthOf(today)) return null;
	return "Este mês ainda não acabou: o total pode mudar depois do pagamento.";
}

/**
 * The payment on paper, one line for the partner to read.
 *
 * Example: `paperPaidText(paid, 45_269)` → `"Repasse pago em 10/03/2027: R$ 412,69.
 * Faltam R$ 40,00 para o total do mês, que agora é R$ 452,69."`.
 */
export function paperPaidText(
	{ payment, settlement }: TransferPaidView,
	totalCents: Cents,
): string | null {
	if (payment) {
		const paid = `Repasse pago em ${formatDate(payment.paidDate)}: ${formatBRL(payment.amountCents)}.`;
		return [paid, differenceText(settlement, totalCents)].filter(Boolean).join(" ");
	}
	if (settlement.status === "none") return null;
	return `Repasse ainda não pago. Vencimento: ${formatDate(settlement.dueDate)}.`;
}

/**
 * The payment in the clinic's own sheet of every partner: as `paperPaidText`,
 * but it says what is late, which the partner's own report leaves out.
 *
 * Example: `overviewPaidText(late, 9984)` → `"Vencido há 5 dias, ainda não pago.
 * Vencimento: 10/03/2027."`.
 */
export function overviewPaidText(
	paid: TransferPaidView,
	totalCents: Cents,
): string | null {
	const { settlement } = paid;
	if (settlement.status !== "overdue") return paperPaidText(paid, totalCents);
	return `${statusLabel(settlement)}, ainda não pago. Vencimento: ${formatDate(settlement.dueDate)}.`;
}

/**
 * What undoing a payment does. A month that adds up to nothing by now leaves
 * nothing to pay, and has no month to go back to in the cash flow.
 *
 * Example: `undoText(payment, "2027-02", 0)` → `"O pagamento de R$ 412,69 em
 * 10/03/2027 é apagado e sai do fluxo de caixa."`.
 */
export function undoText(
	payment: TransferPaid,
	month: YearMonth,
	totalCents: Cents,
): string {
	const erased = `O pagamento de ${formatBRL(payment.amountCents)} em ${formatDate(payment.paidDate)} é apagado`;
	if (totalCents <= 0) return `${erased} e sai do fluxo de caixa.`;
	return `${erased}. O repasse de ${formatMonth(month)} volta a ficar a pagar e, no fluxo de caixa, volta para o mês dele.`;
}
