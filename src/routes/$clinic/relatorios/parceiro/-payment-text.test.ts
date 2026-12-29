import { describe, expect, it } from "vitest";
import type { TransferPaidView } from "../../../../core/use-cases/partner-reports.ts";
import { overviewPaidText, undoText } from "./-payment-text.ts";

const payment = { paidDate: "2027-03-10", amountCents: 41_269 };

describe("undoText", () => {
	it("says the transfer is to pay again", () => {
		expect(undoText(payment, "2027-02", 45_269)).toBe(
			"O pagamento de R$\u00a0412,69 em 10/03/2027 é apagado. O repasse de fevereiro de 2027 volta a ficar a pagar e, no fluxo de caixa, volta para o mês dele.",
		);
	});

	it("does not, in a month that adds up to nothing", () => {
		expect(undoText(payment, "2027-02", 0)).toBe(
			"O pagamento de R$\u00a0412,69 em 10/03/2027 é apagado e sai do fluxo de caixa.",
		);
	});
});

describe("overviewPaidText", () => {
	const unpaid = (status: "due" | "overdue", daysLate: number) =>
		({
			payment: null,
			settlement: { status, daysLate, dueDate: "2027-03-10" },
		}) as TransferPaidView;

	it("says a transfer is late, and how late", () => {
		expect(overviewPaidText(unpaid("overdue", 5), 9984)).toBe(
			"Vencido há 5 dias, ainda não pago. Vencimento: 10/03/2027.",
		);
		expect(overviewPaidText(unpaid("due", 0), 9984)).toBe(
			"Repasse ainda não pago. Vencimento: 10/03/2027.",
		);
	});
});
