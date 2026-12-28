import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import {
	OPEN_APPOINTMENTS,
	OPEN_PATIENT,
} from "../../support/appointment-workshop-data.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";
import { seedAppointments } from "./seeded-appointments.ts";

/**
 * What the workshop "oficina-listas" needs beyond the common registrations:
 * more open appointments than the "Em aberto" screen shows at first.
 *
 * Example: `await seedLongListsWorkshop(kit, context, registry)`.
 */
export async function seedLongListsWorkshop(
	kit: SeedKit,
	context: ClinicContext,
	registry: WorkshopRegistry,
): Promise<void> {
	await seedAppointments(
		kit.repos,
		context,
		registry,
		[OPEN_PATIENT],
		OPEN_APPOINTMENTS,
	);
}
