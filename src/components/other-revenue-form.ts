import { type BasisPoints, type Cents, readMoney } from "../core/domain/money.ts";
import { NEW_PAYER } from "./other-revenue-fields.tsx";
import { readPercent } from "./percent-input.tsx";

/** What the "outra receita" form sends, besides what identifies the record. */
export interface OtherRevenueFields {
	payerId: string;
	newPayerName: string | null;
	description: string;
	date: string | null;
	expectedDate: string | null;
	amountCents: Cents;
	paymentMethodId: string;
	notes: string;
}

export interface TermsInput {
	hasInvoice: boolean;
	partnerId: string;
	commissionRateBps: BasisPoints | null;
}

/**
 * Reads the form; the rules stay in the use case. A field the form does not
 * show ("Previsto para" of what already arrived) comes as null.
 *
 * Example: `readRevenueFields(new FormData(form))` → `{ fields: { amountCents: 200_000, … } }`.
 */
export function readRevenueFields(
	form: FormData,
): { fields: OtherRevenueFields } | { error: string } {
	const text = (name: string) => String(form.get(name) ?? "");
	const amountCents = readMoney(text("amount"));
	if (amountCents === null) {
		return { error: "Valor inválido. Use um número como 150,00." };
	}
	const payerId = text("payerId");
	const isNewPayer = payerId === NEW_PAYER;
	return {
		fields: {
			payerId: isNewPayer ? "" : payerId,
			newPayerName: isNewPayer ? text("newPayerName") : null,
			description: text("description"),
			date: text("date") || null,
			expectedDate: text("expectedDate") || null,
			amountCents,
			paymentMethodId: text("paymentMethodId"),
			notes: text("notes"),
		},
	};
}

/** Invoice, partner and commission of the form. */
export function readTerms(form: FormData): { terms: TermsInput } | { error: string } {
	const partnerId = String(form.get("partnerId") ?? "");
	const hasInvoice = form.get("hasInvoice") !== null;
	if (partnerId === "") {
		return { terms: { hasInvoice, partnerId, commissionRateBps: null } };
	}
	const commissionRateBps = readPercent(form.get("commission"));
	if (commissionRateBps === null) {
		return { error: "Comissão inválida. Use um número de 0 a 100, como 40 ou 37,5." };
	}
	return { terms: { hasInvoice, partnerId, commissionRateBps } };
}
