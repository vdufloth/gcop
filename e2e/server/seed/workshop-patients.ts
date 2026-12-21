import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createEntry } from "../../../src/core/use-cases/entries.ts";
import { createFollowUp } from "../../../src/core/use-cases/follow-ups.ts";
import {
	GUARDED_PATIENT,
	PAGED_PATIENTS,
	WIDE_PATIENT,
} from "../../support/patient-workshop-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-pacientes" needs beyond the common registrations:
 * patients for two pages of one search, a child found by the guardian, and the
 * widest row of the table.
 *
 * Example: `await seedPatientsWorkshop(kit, context, registry)`.
 */
export async function seedPatientsWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	for (const name of PAGED_PATIENTS) {
		await seedPatient(kit.repos, context, { name });
	}
	await seedPatient(kit.repos, context, {
		name: GUARDED_PATIENT.name,
		guardianName: GUARDED_PATIENT.guardianName,
	});
	await seedWidePatient(kit, context, registry);
}

/** The patient with the widest row: long names, a last visit and an overdue follow-up. */
async function seedWidePatient(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	const { name, guardianName, guardianPhone, birthDate } = WIDE_PATIENT;
	const patientId = await seedPatient(kit.repos, context, {
		name,
		guardianName,
		guardianPhone,
		birthDate,
	});
	await createEntry(kit.repos, context, {
		kind: "appointment",
		date: WIDE_PATIENT.visit,
		patientId,
		procedureId: registry.cleaning,
		partnerId: registry.partnerA,
		amountCents: 15000,
		hasInvoice: false,
	});
	await createFollowUp(kit.repos, context, {
		patientId,
		dueDate: WIDE_PATIENT.dueDate,
	});
}
