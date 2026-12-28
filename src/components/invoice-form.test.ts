import { describe, expect, it } from "vitest";
import {
	INVALID_TAX_RATE,
	invoiceDraftConcerns,
	newInvoiceDraft,
	readInvoiceDraft,
} from "./invoice-form.ts";

const TODAY = "2027-03-15";

describe("readInvoiceDraft", () => {
	it("is issued today for the whole value until something is typed", () => {
		expect(readInvoiceDraft(newInvoiceDraft(TODAY), 40_000)).toEqual({
			value: { issueDate: TODAY, amountCents: 40_000, number: "" },
		});
	});

	it("keeps the amount typed", () => {
		const draft = { ...newInvoiceDraft(TODAY), amountCents: 10_000 };
		expect(readInvoiceDraft(draft, 40_000)).toMatchObject({
			value: { amountCents: 10_000 },
		});
	});

	it("carries a rate typed over the clinic's, and refuses an invalid one", () => {
		const draft = newInvoiceDraft(TODAY);
		expect(readInvoiceDraft({ ...draft, taxRateBps: 900 }, 40_000)).toMatchObject({
			value: { taxRateBps: 900 },
		});
		expect(readInvoiceDraft({ ...draft, taxRateBps: null }, 40_000)).toEqual({
			fields: { "invoice-tax-rate": INVALID_TAX_RATE },
		});
	});

	it("has nothing to register when it was not issued yet, or has no invoice", () => {
		expect(readInvoiceDraft(newInvoiceDraft(TODAY, false), 40_000)).toEqual({
			value: null,
		});
		expect(readInvoiceDraft(null, 40_000)).toEqual({ value: null });
	});

	it("refuses an amount that is not one", () => {
		const draft = { ...newInvoiceDraft(TODAY), amountCents: null };
		expect(readInvoiceDraft(draft, 40_000)).toEqual({
			fields: {
				"invoice-amount": "Valor da nota inválido. Use um número como 150,00.",
			},
		});
	});
});

describe("invoiceDraftConcerns", () => {
	it("asks about an amount above the value and a date years away", () => {
		const draft = {
			...newInvoiceDraft(TODAY),
			amountCents: 60_000,
			issueDate: "2017-03-16",
		};
		expect(invoiceDraftConcerns(draft, 50_000, TODAY)).toEqual([
			{ kind: "invoice-excess", excessCents: 10_000 },
			{ kind: "far-invoice", date: "2017-03-16" },
		]);
	});

	it("does not ask to confirm a date ahead, which the field refuses", () => {
		const draft = { ...newInvoiceDraft(TODAY), issueDate: "2029-03-16" };
		expect(invoiceDraftConcerns(draft, 50_000, TODAY)).toEqual([]);
	});

	it("has nothing to ask about the suggested one, or one not issued", () => {
		expect(invoiceDraftConcerns(newInvoiceDraft(TODAY), 50_000, TODAY)).toEqual([]);
		const later = { ...newInvoiceDraft(TODAY, false), amountCents: 60_000 };
		expect(invoiceDraftConcerns(later, 50_000, TODAY)).toEqual([]);
	});
});
