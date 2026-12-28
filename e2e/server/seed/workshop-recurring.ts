import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { registerReceipt } from "../../../src/core/use-cases/receipts.ts";
import { MAIN_USER } from "../../support/accounts.ts";
import { PAID_AHEAD, RECURRING_CLINICS } from "../../support/recurring-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-recorrencias" needs beyond the common
 * registrations: an appointment ahead, already paid for more than its price,
 * and the other clinics the spec's repetitions generate in.
 *
 * Example: `await seedRecurringWorkshop(kit, context, registry)`.
 */
export async function seedRecurringWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	{ patientTeste, cleaning, pix }: WorkshopRegistry,
): Promise<void> {
	const { repos } = kit;
	for (const clinic of RECURRING_CLINICS) {
		if (clinic.slug !== context.clinic.slug) await kit.openClinic(clinic, MAIN_USER);
	}
	const { id } = await createAppointment(repos, context, {
		patientId: patientTeste,
		procedureId: cleaning,
		date: PAID_AHEAD.date,
		partnerId: null,
		amountCents: PAID_AHEAD.amount,
		hasInvoice: false,
	});
	await registerReceipt(repos, context, {
		appointmentId: id,
		date: PAID_AHEAD.paidOn,
		amountCents: PAID_AHEAD.paid,
		paymentMethodId: pix,
	});
}
