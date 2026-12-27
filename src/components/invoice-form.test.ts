import { describe, expect, it } from "vitest";
import { newInvoiceDraft, readInvoiceDraft } from "./invoice-form.ts";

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

	it("has nothing to register when it was not issued yet, or has no invoice", () => {
		expect(readInvoiceDraft(newInvoiceDraft(TODAY, false), 40_000)).toEqual({
			value: null,
		});
		expect(readInvoiceDraft(null, 40_000)).toEqual({ value: null });
	});

	it("refuses an amount that is not one", () => {
		const draft = { ...newInvoiceDraft(TODAY), amountCents: null };
		expect(readInvoiceDraft(draft, 40_000)).toHaveProperty("error");
	});
});
