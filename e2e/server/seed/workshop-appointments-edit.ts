import type { ClinicContext } from "../../../src/core/use-cases/context.ts";
import type { SeedKit, WorkshopRegistry } from "./seed-kit.ts";

/**
 * What the workshop "oficina-edicao" needs beyond the common registrations:
 * nothing, the edit specs create their own appointments.
 *
 * Example: `await seedAppointmentsEditWorkshop(kit, context, registry)`.
 */
export async function seedAppointmentsEditWorkshop(
	_kit: SeedKit,
	_context: ClinicContext,
	_registry: WorkshopRegistry,
): Promise<void> {}
