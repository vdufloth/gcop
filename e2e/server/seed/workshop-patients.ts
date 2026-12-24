import { addNote } from "../../../src/core/use-cases/clinical-notes.ts";
import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import { createEntry } from "../../../src/core/use-cases/entries.ts";
import { createFollowUp } from "../../../src/core/use-cases/follow-ups.ts";
import {
	GUARDED_PATIENT,
	NOTED_PATIENT,
	PAGED_PATIENTS,
	WIDE_PATIENT,
} from "../../support/patient-workshop-data.ts";
import { type SeedKit, seedPatient, type WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-pacientes" needs beyond the common registrations:
 * patients for two pages of one search, a child found by the guardian, the
 * widest row of the table, and a patient with a clinical note already locked.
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
	await seedNotedPatient(kit, context);
}

/** Written days ago, as the use case sees it: by the suite's today it is locked. */
async function seedNotedPatient(kit: SeedKit, context: ClinicContext): Promise<void> {
	const { name, writtenOn, text } = NOTED_PATIENT;
	const patientId = await seedPatient(kit.repos, context, { name });
	const thatDay = { ...context, today: writtenOn };
	const note = { about: "visit", patientId, date: writtenOn, text };
	await addNote(kit.repos, thatDay, note);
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
