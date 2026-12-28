import { describe, expect, it } from "vitest";
import { settlement } from "../../../core/domain/appointment.ts";
import type { AppointmentView } from "../../../core/use-cases/appointments.ts";
import {
	type AppointmentDraft,
	asksForInvoice,
	draftConcerns,
	initialDraft,
	materialWithoutPartner,
	type PartnerOption,
	previewTerms,
	readAppointmentInput,
	receivedNowCents,
	rememberedStart,
	typedCommission,
} from "./-appointment-draft.ts";

const TODAY = "2027-03-10";
const partner: PartnerOption = {
	id: "partner-a",
	name: "Parceira A",
	active: true,
	commissionRateBps: 4000,
};

function draftOf(changes: Partial<AppointmentDraft> = {}): AppointmentDraft {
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
function savedAppointment(receivedCents = 0): AppointmentView {
	return {
		id: "appointment-1",
		version: 3,
		date: "2027-03-01",
		patientId: "patient-1",
		patientName: "Paciente Teste",
		procedureId: null,
		procedureName: null,
		partnerId: partner.id,
		partnerName: partner.name,
		amountCents: 10_000,
		materialCents: 0,
		hasInvoice: true,
		taxRateBps: 600,
		commissionRateBps: 3000,
		notes: null,
		settlement: settlement(10_000, receivedCents),
	} as AppointmentView;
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

describe("readAppointmentInput", () => {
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
		expect(readAppointmentInput(form, draft, partner)).toEqual({
			value: {
				date: TODAY,
				patientId: "patient-1",
				procedureId: "proc-1",
				partnerId: partner.id,
				amountCents: 10_000,
				hasInvoice: true,
				invoice: { issueDate: TODAY, amountCents: 10_000, number: "" },
				materialCents: 1250,
				commissionRateBps: null,
				notes: "obs",
				receivedNow: null,
			},
		});
	});

	it("asks for the invoice only when it was just ticked", () => {
		expect(asksForInvoice({ hasInvoice: true }, undefined)).toBe(true);
		expect(asksForInvoice({ hasInvoice: true }, { hasInvoice: false })).toBe(true);
		expect(asksForInvoice({ hasInvoice: true }, { hasInvoice: true })).toBe(false);
		expect(asksForInvoice({ hasInvoice: true }, { hasInvoice: false }, 1)).toBe(false);
		expect(asksForInvoice({ hasInvoice: false }, undefined)).toBe(false);
	});

	it("refuses every field that cannot be read at once", () => {
		const wrong = draftOf({
			amountCents: null,
			commissionText: "abc",
			receivedNow: true,
			receivedCents: null,
		});
		expect(
			readAppointmentInput(formOf({ amount: "x", material: "x" }), wrong, partner),
		).toEqual({
			fields: {
				"appointment-amount": "Valor inválido. Use um número como 250,00.",
				"appointment-material":
					"Material a repassar inválido. Use um número como 50,00.",
				"appointment-commission":
					"Comissão inválida. Use um número de 0 a 100, como 40 ou 37,5.",
				"appointment-received-amount":
					"Valor recebido inválido. Use um número como 150,00.",
			},
		});
	});

	it("does not blame what only follows a blank amount", () => {
		const blank = draftOf({ amountCents: null, receivedNow: true, hasInvoice: true });
		expect(readAppointmentInput(formOf(), blank, partner)).toEqual({
			fields: { "appointment-amount": "Informe o valor." },
		});
	});

	it("adds the receipt of 'recebido agora', defaulting to the appointment's amount", () => {
		const whole = draftOf({ receivedNow: true, paymentMethodId: "pix" });
		expect(readAppointmentInput(formOf(), whole, partner)).toMatchObject({
			value: { receivedNow: { amountCents: 10_000, paymentMethodId: "pix" } },
		});
		const part = { ...whole, receivedCents: 4000 };
		expect(readAppointmentInput(formOf(), part, partner)).toMatchObject({
			value: { receivedNow: { amountCents: 4000 } },
		});
		const invalid = { ...whole, receivedCents: null };
		expect(readAppointmentInput(formOf(), invalid, partner)).toHaveProperty("fields");
	});
});

describe("receivedNowCents", () => {
	it("is null with the switch off", () => {
		expect(receivedNowCents(draftOf())).toBeNull();
	});
});

describe("previewTerms", () => {
	it("previews a new appointment with the partner's rate and the clinic's tax", () => {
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

	it("keeps the rates frozen on an appointment being edited", () => {
		const appointment = savedAppointment();
		const draft = initialDraft(appointment, {}, TODAY);
		const terms = previewTerms(draft, partner, appointment, 900);
		expect(terms).toMatchObject({ commissionRateBps: 3000, taxRateBps: 600 });
	});

	it("uses the partner's current rate when the field is emptied on edit", () => {
		const appointment = savedAppointment();
		const draft = { ...initialDraft(appointment, {}, TODAY), commissionText: "" };
		expect(previewTerms(draft, partner, appointment, 600).commissionRateBps).toBe(4000);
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
		const appointment = savedAppointment(8000);
		const draft = { ...initialDraft(appointment, {}, TODAY), amountCents: 5000 };
		expect(draftConcerns(draft, appointment, TODAY)).toEqual([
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

	it("has nothing to say about an ordinary appointment or an unreadable amount", () => {
		expect(draftConcerns(draftOf(), undefined, TODAY)).toEqual([]);
		expect(draftConcerns(draftOf({ amountCents: null }), undefined, TODAY)).toEqual([]);
	});
});

describe("rememberedStart", () => {
	const options = {
		today: TODAY,
		partners: [partner, { ...partner, id: "old", active: false }],
		paymentMethods: [{ id: "pix", name: "Pix", active: true }],
	};

	it("starts with the choices still offered", () => {
		const choices = { partnerId: partner.id, paymentMethodId: "pix", hasInvoice: true };
		// Ticked by the app: without a remembered answer, "not issued yet".
		expect(rememberedStart(choices, options)).toMatchObject({
			...choices,
			invoice: { issued: false },
		});
		const issued = rememberedStart({ ...choices, invoiceIssued: true }, options);
		expect(issued.invoice).toMatchObject({ issued: true, issueDate: TODAY });
	});

	it("leaves out a partner or payment method that is inactive or gone", () => {
		expect(
			rememberedStart({ partnerId: "old", paymentMethodId: "gone" }, options),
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
