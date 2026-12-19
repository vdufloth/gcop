import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "../../infra/db/client.ts";
import { runMigrations } from "../../infra/db/migrate.ts";
import { createRepositories } from "../../infra/db/repositories.ts";
import * as schema from "../../infra/db/schema.ts";
import { newId } from "../domain/id.ts";
import type { Repositories } from "../ports/repositories.ts";
import { type ClinicContext, resolveClinicContext } from "./context.ts";
import { createEntry } from "./create-entry.ts";
import { getYearlySummary } from "./get-yearly-summary.ts";
import { registerReceipt } from "./register-receipt.ts";

/** Runs against a real in-memory SQLite database with the real migrations. */
let db: Db;
let repos: Repositories;
let context: ClinicContext;
let partnerId: string;
let patientId: string;

async function seedClinic(slug: string, userId: string) {
	const clinicId = newId();
	await db.insert(schema.clinics).values({
		id: clinicId,
		slug,
		name: `Clínica ${slug}`,
		timeZone: "America/Sao_Paulo",
		taxRateBps: 600,
		followUpAlertDays: 15,
	});
	await db
		.insert(schema.user)
		.values({ id: userId, name: "Pessoa Teste", email: `${userId}@example.test` });
	await db
		.insert(schema.memberships)
		.values({ id: newId(), clinicId, userId, role: "owner" });
	return clinicId;
}

beforeEach(async () => {
	db = createDb(":memory:");
	runMigrations(db);
	repos = createRepositories(db);

	const clinicId = await seedClinic("exemplo", "user-1");
	partnerId = newId();
	patientId = newId();
	await db.insert(schema.partners).values({
		id: partnerId,
		clinicId,
		name: "Parceira A",
		commissionRateBps: 4000,
		active: true,
	});
	await db
		.insert(schema.patients)
		.values({ id: patientId, clinicId, name: "Paciente Teste", active: true });
	context = await resolveClinicContext(repos, {
		clinicSlug: "exemplo",
		userId: "user-1",
	});
});

describe("resolveClinicContext", () => {
	it("rejects users who are not members of the clinic", async () => {
		await seedClinic("outra", "user-2");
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
		await db.update(schema.partners).set({ commissionRateBps: 5000 });
		await db.update(schema.clinics).set({ taxRateBps: 900 });

		const saved = await repos.entries.findById(context.clinic.id, id);
		expect(saved).toMatchObject({
			taxRateBps: 600,
			commissionRateBps: 4000,
			materialCents: 0,
		});
	});

	it("has no commission without a partner", async () => {
		const payerId = newId();
		await db.insert(schema.payers).values({
			id: payerId,
			clinicId: context.clinic.id,
			name: "Prefeitura Exemplo",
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
		const otherClinicId = await seedClinic("outra", "user-2");
		const foreignPartner = newId();
		await db.insert(schema.partners).values({
			id: foreignPartner,
			clinicId: otherClinicId,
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
	});

	it("does not see another clinic's data", async () => {
		await createEntry(repos, context, {
			kind: "appointment",
			date: "2027-03-10",
			patientId,
			amountCents: 40_000,
			hasInvoice: false,
		});
		await seedClinic("outra", "user-2");
		const other = await resolveClinicContext(repos, {
			clinicSlug: "outra",
			userId: "user-2",
		});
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
		await seedClinic("outra", "user-2");
		const other = await resolveClinicContext(repos, {
			clinicSlug: "outra",
			userId: "user-2",
		});
		await expect(
			registerReceipt(repos, other, { entryId, date: "2027-03-10", amountCents: 100 }),
		).rejects.toMatchObject({ code: "not_found" });
	});
});
