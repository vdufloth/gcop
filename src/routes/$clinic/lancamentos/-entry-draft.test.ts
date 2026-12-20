import { describe, expect, it } from "vitest";
import { settlement } from "../../../core/domain/entry.ts";
import type { EntryView } from "../../../core/use-cases/entries.ts";
import {
	draftConcerns,
	type EntryDraft,
	initialDraft,
	materialWithoutPartner,
	type PartnerOption,
	previewTerms,
	readEntryInput,
	receivedNowCents,
	rememberedStart,
	typedCommission,
} from "./-entry-draft.ts";

const TODAY = "2027-03-10";
const partner: PartnerOption = {
	id: "partner-a",
	name: "Parceira A",
	active: true,
	commissionRateBps: 4000,
};

function draftOf(changes: Partial<EntryDraft> = {}): EntryDraft {
	return {
		...initialDraft(undefined, {}, TODAY),
		amountCents: 10_000,
		partnerId: partner.id,
		...changes,
	};
}

function formOf(fields: Record<string, string> = {}): FormData {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) form.set(name, value);
	return form;
}

/** A saved appointment of 100,00 with Parceira A frozen at 30% and 6% tax. */
function savedEntry(receivedCents = 0): EntryView {
	return {
		id: "entry-1",
		version: 3,
		kind: "appointment",
		date: "2027-03-01",
		patientId: "patient-1",
		patientName: "Paciente Teste",
		payerId: null,
		payerName: null,
		procedureId: null,
		procedureName: null,
		partnerId: partner.id,
		partnerName: partner.name,
		description: null,
		durationMinutes: null,
		amountCents: 10_000,
		materialCents: 0,
		hasInvoice: true,
		taxRateBps: 600,
		commissionRateBps: 3000,
		notes: null,
		settlement: settlement(10_000, receivedCents),
	} as EntryView;
}

describe("typedCommission", () => {
	it("sends nothing while the field is untouched or there is no partner", () => {
		expect(typedCommission({ commissionText: null }, partner)).toEqual({ value: null });
		expect(typedCommission({ commissionText: "50" }, null)).toEqual({ value: null });
	});

	it("reads what was typed", () => {
		expect(typedCommission({ commissionText: "37,5" }, partner)).toEqual({
			value: 3750,
		});
		expect(typedCommission({ commissionText: "0" }, partner)).toEqual({ value: 0 });
	});

	it("takes an emptied field as the partner's current rate", () => {
		expect(typedCommission({ commissionText: "  " }, partner)).toEqual({ value: 4000 });
	});

	it("refuses what is not a percentage up to 100", () => {
		expect(typedCommission({ commissionText: "abc" }, partner)).toHaveProperty("error");
		expect(typedCommission({ commissionText: "101" }, partner)).toHaveProperty("error");
	});
});

describe("readEntryInput", () => {
	it("builds an appointment from the draft and the form", () => {
		const draft = draftOf({
			patient: {
				id: "patient-1",
				name: "Paciente Teste",
				guardianName: null,
				birthDate: null,
			},
			hasInvoice: true,
		});
		const form = formOf({ material: "12,50", procedureId: "proc-1", notes: "obs" });
		expect(readEntryInput(form, draft, partner)).toEqual({
			value: {
				kind: "appointment",
				date: TODAY,
				patientId: "patient-1",
				procedureId: "proc-1",
				partnerId: partner.id,
				amountCents: 10_000,
				hasInvoice: true,
				materialCents: 1250,
				commissionRateBps: null,
				notes: "obs",
				receivedNow: null,
			},
		});
	});

	it("builds a contract, reading the hours as 1,5 or 1:30", () => {
		const draft = draftOf({ kind: "contract", partnerId: "" });
		const read = (hours: string) =>
			readEntryInput(
				formOf({ payerId: "payer-1", description: "Aulas", hours }),
				draft,
				null,
			);
		expect(read("1,5")).toMatchObject({
			value: { kind: "contract", payerId: "payer-1", durationMinutes: 90 },
		});
		expect(read("1:30")).toMatchObject({ value: { durationMinutes: 90 } });
		expect(read("")).toMatchObject({ value: { durationMinutes: null } });
		expect(read("uma")).toHaveProperty("error");
	});

	it("refuses an invalid amount, material or commission", () => {
		expect(
			readEntryInput(formOf(), draftOf({ amountCents: null }), partner),
		).toHaveProperty("error");
		expect(
			readEntryInput(formOf({ material: "x" }), draftOf(), partner),
		).toHaveProperty("error");
		expect(
			readEntryInput(formOf(), draftOf({ commissionText: "abc" }), partner),
		).toHaveProperty("error");
	});

	it("adds the receipt of 'recebido agora', defaulting to the entry's amount", () => {
		const whole = draftOf({ receivedNow: true, paymentMethodId: "pix" });
		expect(readEntryInput(formOf(), whole, partner)).toMatchObject({
			value: { receivedNow: { amountCents: 10_000, paymentMethodId: "pix" } },
		});
		const part = { ...whole, receivedCents: 4000 };
		expect(readEntryInput(formOf(), part, partner)).toMatchObject({
			value: { receivedNow: { amountCents: 4000 } },
		});
		const invalid = { ...whole, receivedCents: null };
		expect(readEntryInput(formOf(), invalid, partner)).toHaveProperty("error");
	});
});

describe("receivedNowCents", () => {
	it("is null with the switch off", () => {
		expect(receivedNowCents(draftOf())).toBeNull();
	});
});

describe("previewTerms", () => {
	it("previews a new entry with the partner's rate and the clinic's tax", () => {
		const terms = previewTerms(draftOf({ hasInvoice: true }), partner, undefined, 600);
		expect(terms).toMatchObject({
			untouchedRateBps: 4000,
			partnerRateBps: 4000,
			commissionRateBps: 4000,
			commissionError: null,
			taxRateBps: 600,
		});
		expect(terms.preview).toMatchObject({ taxCents: 600, commissionCents: 4000 });
	});

	it("keeps the rates frozen on an entry being edited", () => {
		const entry = savedEntry();
		const draft = initialDraft(entry, {}, TODAY);
		const terms = previewTerms(draft, partner, entry, 900);
		expect(terms).toMatchObject({ commissionRateBps: 3000, taxRateBps: 600 });
	});

	it("uses the partner's current rate when the field is emptied on edit", () => {
		const entry = savedEntry();
		const draft = { ...initialDraft(entry, {}, TODAY), commissionText: "" };
		expect(previewTerms(draft, partner, entry, 600).commissionRateBps).toBe(4000);
	});

	it("shows the error and no preview number for an invalid commission", () => {
		const terms = previewTerms(
			draftOf({ commissionText: "abc" }),
			partner,
			undefined,
			600,
		);
		expect(terms.preview).toBeNull();
		expect(terms.commissionRateBps).toBeNull();
		expect(terms.commissionError).toMatch(/Comissão inválida/);
	});
});

describe("draftConcerns", () => {
	it("warns when the amount goes below what was received", () => {
		const entry = savedEntry(8000);
		const draft = { ...initialDraft(entry, {}, TODAY), amountCents: 5000 };
		expect(draftConcerns(draft, entry, TODAY)).toEqual([
			{ kind: "overpayment", excessCents: 3000, balanceCents: 0 },
		]);
	});

	it("warns when 'recebido agora' is above the amount and when the date is far", () => {
		const above = draftOf({ receivedNow: true, receivedCents: 12_000 });
		expect(
			draftConcerns(above, undefined, TODAY).map((concern) => concern.kind),
		).toEqual(["overpayment"]);
		const far = draftOf({ date: "2029-01-01" });
		expect(draftConcerns(far, undefined, TODAY).map((concern) => concern.kind)).toEqual(
			["far-date"],
		);
	});

	it("has nothing to say about an ordinary entry or an unreadable amount", () => {
		expect(draftConcerns(draftOf(), undefined, TODAY)).toEqual([]);
		expect(draftConcerns(draftOf({ amountCents: null }), undefined, TODAY)).toEqual([]);
	});
});

describe("rememberedStart", () => {
	const options = {
		partners: [partner, { ...partner, id: "old", active: false }],
		paymentMethods: [{ id: "pix", name: "Pix", active: true }],
	};

	it("starts with the choices still offered", () => {
		const choices = { partnerId: partner.id, paymentMethodId: "pix", hasInvoice: true };
		expect(rememberedStart(choices, options, "appointment")).toEqual(choices);
	});

	it("gives a contract only the payment method", () => {
		const choices = { partnerId: partner.id, paymentMethodId: "pix", hasInvoice: true };
		expect(rememberedStart(choices, options, "contract")).toEqual({
			paymentMethodId: "pix",
		});
	});

	it("leaves out a partner or payment method that is inactive or gone", () => {
		expect(
			rememberedStart(
				{ partnerId: "old", paymentMethodId: "gone" },
				options,
				"appointment",
			),
		).toEqual({});
	});
});

describe("materialWithoutPartner", () => {
	it("is true only with material and no partner chosen", () => {
		expect(materialWithoutPartner({ materialCents: 5000, partnerId: "" })).toBe(true);
		expect(materialWithoutPartner({ materialCents: 5000, partnerId: "p1" })).toBe(
			false,
		);
		expect(materialWithoutPartner({ materialCents: 0, partnerId: "" })).toBe(false);
		expect(materialWithoutPartner({ materialCents: null, partnerId: "" })).toBe(false);
	});
});
