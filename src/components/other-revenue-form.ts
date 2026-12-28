import { type BasisPoints, type Cents, readMoney } from "../core/domain/money.ts";
import type { FieldErrors } from "../lib/field-problems.ts";
import { ISSUED_FIELD_IDS } from "./invoice-form.ts";
import { INVALID_AMOUNT } from "./money-input.tsx";
import { INVALID_COMMISSION, NEW_PAYER } from "./other-revenue-fields.tsx";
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
	partnerId: string;
	commissionRateBps: BasisPoints | null;
}

/** Where each thing the server may refuse is typed, by its path in the input. */
export const REVENUE_FIELD_IDS = {
	payerId: "revenue-payer",
	newPayerName: "revenue-new-payer",
	// A new payer is registered along: "there is one by that name already".
	name: "revenue-new-payer",
	description: "revenue-description",
	date: "revenue-date",
	expectedDate: "revenue-expected",
	amountCents: "revenue-amount",
	paymentMethodId: "revenue-method",
	partnerId: "revenue-partner",
	commissionRateBps: "revenue-commission",
	"terms.partnerId": "revenue-partner",
	"terms.commissionRateBps": "revenue-commission",
	notes: "revenue-notes",
	...ISSUED_FIELD_IDS,
};

/**
 * Reads the form; the rules stay in the use case. A field the form does not
 * show ("Previsto para" of what already arrived) comes as null.
 *
 * Example: `readRevenueFields(new FormData(form))` → `{ fields: { amountCents: 200_000, … } }`.
 */
export function readRevenueFields(
	form: FormData,
): { fields: OtherRevenueFields } | { problems: FieldErrors } {
	const text = (name: string) => String(form.get(name) ?? "");
	const amountCents = readMoney(text("amount"));
	if (amountCents === null) return { problems: { "revenue-amount": INVALID_AMOUNT } };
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

/** Partner and commission of the form. */
export function readTerms(
	form: FormData,
): { terms: TermsInput } | { problems: FieldErrors } {
	const partnerId = String(form.get("partnerId") ?? "");
	if (partnerId === "") {
		return { terms: { partnerId, commissionRateBps: null } };
	}
	const commissionRateBps = readPercent(form.get("commission"));
	if (commissionRateBps === null) {
		return { problems: { "revenue-commission": INVALID_COMMISSION } };
	}
	return { terms: { partnerId, commissionRateBps } };
}
