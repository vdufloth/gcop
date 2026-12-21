import { beforeEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/test-app.ts";
import { newId } from "../domain/id.ts";
import type { Repositories } from "../ports/index.ts";
import { type ClinicContext, resolveClinicContext } from "./context.ts";
import { createEntry } from "./entries.ts";
import { registerReceipt } from "./receipts.ts";
import { getMonthlySummary, getYearlySummary } from "./summaries.ts";

/** Runs against a real in-memory SQLite database with the real migrations. */
let app: TestApp;
let repos: Repositories;
let context: ClinicContext;
let partnerId: string;
let patientId: string;

beforeEach(async () => {
	app = createTestApp();
	({ repos } = app);
	context = await app.seedClinic("exemplo", "user-1");
	const clinicId = context.clinic.id;
	partnerId = newId();
	patientId = newId();
	await repos.partners.insert(clinicId, {
		id: partnerId,
		name: "Parceira A",
		commissionRateBps: 4000,
		active: true,
	});
	await repos.patients.insert(clinicId, {
		id: patientId,
		name: "Paciente Teste",
		searchName: "paciente teste",
		birthDate: null,
		guardianName: null,
		guardianSearchName: null,
		guardianPhone: null,
		notes: null,
		active: true,
	});
});

describe("resolveClinicContext", () => {
	it("rejects users who are not members of the clinic", async () => {
		await app.seedClinic("outra", "user-2");
		await expect(
			resolveClinicContext(repos, { clinicSlug: "exemplo", userId: "user-2" }),
		).rejects.toMatchObject({ code: "not_found" });
		await expect(
			resolveClinicContext(repos, { clinicSlug: "nao-existe", userId: "user-1" }),
		).rejects.toMatchObject({ code: "not_found" });
	});
});

describe("createEntry", () => {
	it("freezes the tax and commission rates on the entry", async () => {
		const { id } = await createEntry(repos, context, {
			kind: "appointment",
			date: "2027-03-10",
			patientId,
			partnerId,
			amountCents: 40_000,
			hasInvoice: true,
		});

		// Rates change afterwards; the entry must keep the old ones.
		const clinicId = context.clinic.id;
		await repos.partners.update(clinicId, partnerId, { commissionRateBps: 5000 });
		await repos.clinics.updateSettings(clinicId, {
			name: context.clinic.name,
			taxRateBps: 900,
			followUpAlertDays: 15,
			theme: "lavanda",
		});

		const saved = await repos.entries.findById(context.clinic.id, id);
		expect(saved).toMatchObject({
			taxRateBps: 600,
			commissionRateBps: 4000,
			materialCents: 0,
		});
	});

	it("has no commission without a partner", async () => {
		const payerId = newId();
		await repos.payers.insert(context.clinic.id, {
			id: payerId,
			name: "Prefeitura Exemplo",
			notes: null,
			active: true,
		});
		const { id } = await createEntry(repos, context, {
			kind: "contract",
			date: "2027-03-31",
			payerId,
			description: "Horas de março",
			durationMinutes: 1200,
			amountCents: 281_592,
			hasInvoice: true,
		});
		const saved = await repos.entries.findById(context.clinic.id, id);
		expect(saved).toMatchObject({
			kind: "contract",
			commissionRateBps: 0,
			patientId: null,
			payerId,
		});
	});

	it("rejects a partner from another clinic", async () => {
		const otherClinicId = (await app.seedClinic("outra", "user-2")).clinic.id;
		const foreignPartner = newId();
		await repos.partners.insert(otherClinicId, {
			id: foreignPartner,
			name: "Parceira B",
			commissionRateBps: 3000,
			active: true,
		});
		await expect(
			createEntry(repos, context, {
				kind: "appointment",
				date: "2027-03-10",
				patientId,
				partnerId: foreignPartner,
				amountCents: 10_000,
				hasInvoice: false,
			}),
		).rejects.toMatchObject({ code: "invalid" });
	});

	it("rejects invalid input", async () => {
		await expect(
			createEntry(repos, context, {
				kind: "appointment",
				date: "2027-02-30",
				patientId,
				amountCents: 10_000,
				hasInvoice: false,
			}),
		).rejects.toThrow();
	});
});

describe("registerReceipt and getYearlySummary", () => {
	it("tracks the balance and books each installment in its month", async () => {
		const { id: entryId } = await createEntry(repos, context, {
			kind: "appointment",
			date: "2027-03-10",
			patientId,
			partnerId,
			amountCents: 40_000,
			hasInvoice: true,
			materialCents: 5000,
		});

		const first = await registerReceipt(repos, context, {
			entryId,
			date: "2027-03-10",
			amountCents: 20_000,
		});
		expect(first.settlement).toMatchObject({ status: "partial", openCents: 20_000 });

		const second = await registerReceipt(repos, context, {
			entryId,
			date: "2027-04-05",
			amountCents: 20_000,
		});
		expect(second.settlement).toMatchObject({ status: "paid", openCents: 0 });

		const year = await getYearlySummary(repos, context, { year: 2027 });
		expect(year).toHaveLength(12);
		expect(year[2]).toMatchObject({
			month: "2027-03",
			revenueCents: 40_000,
			openCents: 0,
			receivedCents: 20_000,
			taxCents: 1200,
			materialCents: 5000,
			transferTotalCents: 13_000,
			profitBeforeFixedCostsCents: 5800,
		});
		expect(year[3]).toMatchObject({
			month: "2027-04",
			revenueCents: 0,
			receivedCents: 20_000,
			profitBeforeFixedCostsCents: 10_800,
		});

		// One month alone gives the same statement as that month of the year;
		// without a month it is the clinic's current one (March 2027 in tests).
		expect(await getMonthlySummary(repos, context, { month: "2027-04" })).toEqual(
			year[3],
		);
		expect(await getMonthlySummary(repos, context)).toEqual(year[2]);
		await expect(getMonthlySummary(repos, context, { month: "abril" })).rejects.toThrow(
			"Mês inválido.",
		);
	});

	it("does not see another clinic's data", async () => {
		await createEntry(repos, context, {
			kind: "appointment",
			date: "2027-03-10",
			patientId,
			amountCents: 40_000,
			hasInvoice: false,
		});
		const other = await app.seedClinic("outra", "user-2");
		const year = await getYearlySummary(repos, other, { year: 2027 });
		expect(year.every((month) => month.revenueCents === 0)).toBe(true);
	});

	it("refuses a receipt for an entry of another clinic", async () => {
		const { id: entryId } = await createEntry(repos, context, {
			kind: "appointment",
			date: "2027-03-10",
			patientId,
			amountCents: 40_000,
			hasInvoice: false,
		});
		const other = await app.seedClinic("outra", "user-2");
		await expect(
			registerReceipt(repos, other, { entryId, date: "2027-03-10", amountCents: 100 }),
		).rejects.toMatchObject({ code: "not_found" });
	});
});
