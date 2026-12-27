import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import type { SeededAppointment } from "../../support/appointment-workshop-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/*
 * Writes the appointments of support/appointment-workshop-data.ts into a workshop,
 * through the real use cases.
 */

type Repos = SeedKit["repos"];

function appointmentInput(
	appointment: SeededAppointment,
	registry: WorkshopRegistry,
	patients: Map<string, string>,
): Record<string, unknown> {
	const partners = { A: registry.partnerA, B: registry.partnerB };
	const procedures = { Limpeza: registry.cleaning, Restauração: registry.filling };
	return {
		patientId: patients.get(appointment.patient),
		procedureId: appointment.procedure ? procedures[appointment.procedure] : null,
		date: appointment.date,
		partnerId: appointment.partner ? partners[appointment.partner] : null,
		amountCents: appointment.amount,
		hasInvoice: appointment.invoice,
	};
}

/**
 * Registers the patients and then the appointments with their receipts.
 *
 * Example: `await seedAppointments(kit.repos, context, registry, FILTER_PATIENTS, FILTER_APPOINTMENTS)`.
 */
export async function seedAppointments(
	repos: Repos,
	context: ClinicContext,
	registry: WorkshopRegistry,
	patientNames: string[],
	appointments: SeededAppointment[],
): Promise<void> {
	const methods = { Pix: registry.pix, Dinheiro: registry.cash };
	const patients = new Map<string, string>();
	for (const name of patientNames) {
		patients.set(name, await seedPatient(repos, context, { name }));
	}
	for (const appointment of appointments) {
		const { id } = await createAppointment(
			repos,
			context,
			appointmentInput(appointment, registry, patients),
		);
		for (const receipt of appointment.receipts) {
			await registerReceipt(repos, context, {
				appointmentId: id,
				date: receipt.date,
				amountCents: receipt.amount,
				paymentMethodId: receipt.method ? methods[receipt.method] : null,
				notes: receipt.notes ?? null,
			});
		}
	}
}
