import {
	type CreateAppointmentInput,
	createAppointment,
} from "../core/use-cases/appointments.ts";
import type { ClinicContext } from "../core/use-cases/context.ts";
import { type CreateInvoiceInput, createInvoice } from "../core/use-cases/invoices.ts";
import { createPartner } from "../core/use-cases/partners.ts";
import { createPatient } from "../core/use-cases/patients.ts";
import { createPayer } from "../core/use-cases/payers.ts";
import type { TestApp } from "./test-app.ts";

/** Ids of the invented records a test clinic starts with. */
export interface RevenueFixture {
	patientId: string;
	/** "Parceira A", 40%. */
	partnerId: string;
	/** "Parceira B", 25%. */
	otherPartnerId: string;
	payerId: string;
}

export async function seedPatient(
	app: TestApp,
	clinic: ClinicContext,
	name: string,
): Promise<string> {
	const created = await createPatient(app.repos, clinic, {
		name,
		allowDuplicate: true,
	});
	if (created.status !== "created") throw new Error(`Patient ${name} was not created`);
	return created.id;
}

/**
 * One patient, two partners and a payer in `clinic`, all with invented names.
 *
 * Example: `const mine = await seedRevenueFixture(app, context)`.
 */
export async function seedRevenueFixture(
	app: TestApp,
	clinic: ClinicContext,
): Promise<RevenueFixture> {
	const partner = await createPartner(app.repos, clinic, {
		name: "Parceira A",
		commissionRateBps: 4000,
	});
	const otherPartner = await createPartner(app.repos, clinic, {
		name: "Parceira B",
		commissionRateBps: 2500,
	});
	const payer = await createPayer(app.repos, clinic, { name: "Prefeitura Exemplo" });
	return {
		patientId: await seedPatient(app, clinic, "Paciente Teste"),
		partnerId: partner.id,
		otherPartnerId: otherPartner.id,
		payerId: payer.id,
	};
}

/** An appointment of 400,00 on 10/03/2027 with invoice and "Parceira A", unless overridden. */
export function appointmentOf(
	fixture: RevenueFixture,
	overrides: Partial<CreateAppointmentInput> = {},
): CreateAppointmentInput {
	return {
		date: "2027-03-10",
		patientId: fixture.patientId,
		partnerId: fixture.partnerId,
		amountCents: 40_000,
		hasInvoice: true,
		...overrides,
	};
}

/**
 * Registers an invoice of the appointment, of 400,00 on 10/03/2027 unless overridden.
 * It is written as of the end of 2028, so a test may date it in any month.
 */
export async function seedInvoice(
	app: TestApp,
	clinic: ClinicContext,
	appointmentId: string,
	overrides: Partial<CreateInvoiceInput> = {},
): Promise<string> {
	const later = { ...clinic, today: "2028-12-31" };
	const { id } = await createInvoice(app.repos, later, {
		source: { of: "appointment", appointmentId },
		issueDate: "2027-03-10",
		amountCents: 40_000,
		...overrides,
	});
	return id;
}

/** Creates `appointmentOf(fixture, overrides)` and returns its id. */
export async function seedAppointment(
	app: TestApp,
	clinic: ClinicContext,
	fixture: RevenueFixture,
	overrides: Partial<CreateAppointmentInput> = {},
): Promise<string> {
	const { id } = await createAppointment(
		app.repos,
		clinic,
		appointmentOf(fixture, overrides),
	);
	return id;
}
