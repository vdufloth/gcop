import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import {
	FROZEN_APPOINTMENT,
	FROZEN_PATIENT,
	UNINVOICED_APPOINTMENT,
	UNINVOICED_PATIENT,
} from "../../support/frozen-rates-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-percentuais" needs beyond the common
 * registrations: two appointments created while the clinic's tax rate is still the
 * 6% it was born with. The spec raises the rate and checks they did not move;
 * through the screen there would be no way to get back an appointment "from before".
 *
 * Example: `await seedFrozenRatesWorkshop(kit, context, registry)`.
 */
export async function seedFrozenRatesWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	const invoiced = await createAppointment(kit.repos, context, {
		patientId: await seedPatient(kit.repos, context, { name: FROZEN_PATIENT }),
		procedureId: registry.cleaning,
		partnerId: registry.partnerA,
		date: FROZEN_APPOINTMENT.date,
		amountCents: FROZEN_APPOINTMENT.amount,
		materialCents: FROZEN_APPOINTMENT.material,
		hasInvoice: true,
	});
	await registerReceipt(kit.repos, context, {
		appointmentId: invoiced.id,
		date: FROZEN_APPOINTMENT.date,
		amountCents: FROZEN_APPOINTMENT.received,
		paymentMethodId: registry.pix,
	});
	await createAppointment(kit.repos, context, {
		patientId: await seedPatient(kit.repos, context, { name: UNINVOICED_PATIENT }),
		partnerId: null,
		date: UNINVOICED_APPOINTMENT.date,
		amountCents: UNINVOICED_APPOINTMENT.amount,
		hasInvoice: false,
	});
}
