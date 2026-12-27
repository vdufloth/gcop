import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import {
	FILTER_APPOINTMENTS,
	FILTER_PATIENTS,
	LONG_APPOINTMENTS,
	LONG_PATIENTS,
	WIDE_APPOINTMENTS,
	WIDE_PATIENTS,
} from "../../support/appointment-workshop-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";
import { seedAppointments } from "./seeded-appointments.ts";

/**
 * What the workshop "oficina-atendimentos" needs beyond the common registrations.
 *
 * Example: `await seedAppointmentsWorkshop(kit, context, registry)`.
 */
export async function seedAppointmentsWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	// A month of its own for the list filters and totals; no test writes to it.
	await seedAppointments(
		kit.repos,
		context,
		registry,
		FILTER_PATIENTS,
		FILTER_APPOINTMENTS,
	);
	// A month longer than the list's first step, for "Mostrar mais".
	await seedAppointments(
		kit.repos,
		context,
		registry,
		LONG_PATIENTS,
		LONG_APPOINTMENTS,
	);
	// The widest rows the table must hold without cutting anything.
	await seedAppointments(
		kit.repos,
		context,
		registry,
		WIDE_PATIENTS,
		WIDE_APPOINTMENTS,
	);
}
