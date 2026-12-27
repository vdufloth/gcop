import { createAppointment } from "../../../src/core/use-cases/appointments.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { FOLLOW_UP_ORIGIN } from "../../support/follow-up-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-retornos" needs beyond the common registrations:
 * a patient with one appointment, for the follow-up planned from it
 * (everything else the specs create through the screens, per test).
 *
 * Example: `await seedFollowUpsWorkshop(kit, context, registry)`.
 */
export async function seedFollowUpsWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	const patientId = await seedPatient(kit.repos, context, {
		name: FOLLOW_UP_ORIGIN.patient,
	});
	await createAppointment(kit.repos, context, {
		patientId,
		procedureId: registry.cleaning,
		date: FOLLOW_UP_ORIGIN.date,
		partnerId: registry.partnerA,
		amountCents: FOLLOW_UP_ORIGIN.amount,
		hasInvoice: false,
	});
}
